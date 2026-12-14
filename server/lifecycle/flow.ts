import { methodology as m } from '../../shared/methodology.ts';
import type { CleanFlow, GoldenEvidence, GoldenKey, LargeEntry, Metrics, Trade } from '../../shared/types.ts';

/**
 * Golden evidence, docs/METHODOLOGY.md#golden-setup-and-confirmation. Pure functions over trades read from CoinGecko
 * `trades/range` and the holder count of `holders_chart`; the reads themselves live in server/golden-read.ts.
 * Groups are named by what the wallets did in the window (one way, both ways, a large entry), never by a role.
 */

const num = (value: unknown) => {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

/** A CoinGecko trade row. */
export const tradeRow = ({ attributes: a }: any): Trade => ({
  at: a.block_timestamp, kind: a.kind === 'sell' ? 'sell' : 'buy', usd: num(a.volume_in_usd) ?? 0,
  wallet: a.tx_from_address, tx: a.tx_hash,
});

const hour = 3600000;

/** Per-wallet totals of the trades at or after `from`. */
function byWallet(trades: Trade[], from: number) {
  const wallets = new Map<string, { bought: number; sold: number }>();
  for (const trade of trades) {
    if (Date.parse(trade.at) < from || !trade.wallet || !(trade.usd > 0)) continue;
    const row = wallets.get(trade.wallet) ?? { bought: 0, sold: 0 };
    if (trade.kind === 'buy') row.bought += trade.usd; else row.sold += trade.usd;
    wallets.set(trade.wallet, row);
  }
  return wallets;
}

/** Clean flow since `from`: USD of wallets that only bought or only sold; wallets that did both are counted and left out of the sums. */
export function cleanFlow(trades: Trade[], from: number): CleanFlow {
  const flow: CleanFlow = { buyUsd: 0, sellUsd: 0, wallets: 0, twoWay: 0 };
  for (const { bought, sold } of byWallet(trades, from).values()) {
    flow.wallets++;
    if (bought > 0 && sold > 0) flow.twoWay++;
    else { flow.buyUsd += bought; flow.sellUsd += sold; }
  }
  return flow;
}

/** Clean bought against clean sold, minus one: +0.2 is 20% more bought. Null without clean volume. */
export const flowEdge = (flow: CleanFlow | null | undefined) => !flow || flow.buyUsd + flow.sellUsd <= 0 ? null
  : flow.sellUsd > 0 ? flow.buyUsd / flow.sellUsd - 1 : Infinity;

/** Share of the window's wallets that both bought and sold. */
export const twoWayShare = (flow: CleanFlow | null | undefined) => flow && flow.wallets > 0 ? flow.twoWay / flow.wallets : null;

/** The entry still holds: sold at most 1 − `holdConviction` of what it bought. */
export const entryHolds = (entry: LargeEntry) => entry.boughtUsd > 0 && entry.soldUsd <= (1 - m.golden.holdConviction) * entry.boughtUsd;

/** Holder change over `golden.holderHours`: the newest reading against the newest one at least that old. */
export function holderChange(points: { t: number; holders: number }[]) {
  const last = points.at(-1);
  if (!last) return { holders: null, change: null };
  const base = points.filter((point) => point.t <= last.t - m.golden.holderHours * hour).at(-1);
  return { holders: last.holders, change: base && base.holders > 0 ? last.holders / base.holders - 1 : null };
}

/** Setup read: the last `golden.flowHours` of trades, whole when `complete`, with the holder series. */
export function setupEvidence({ trades, complete, from, to, reserveUsd, holders, at }: {
  trades: Trade[]; complete: boolean; from: string; to: string; reserveUsd: number | null;
  holders: { t: number; holders: number }[] | null; at: string;
}): GoldenEvidence {
  const end = Date.parse(to);
  const wallets = byWallet(trades, Date.parse(from));
  const entries: LargeEntry[] = reserveUsd && reserveUsd > 0 ? [...wallets]
    .filter(([, row]) => row.bought >= m.golden.entryShare * reserveUsd)
    .map(([wallet, row]) => ({ wallet, boughtUsd: row.bought, soldUsd: row.sold, entryShare: row.bought / reserveUsd }))
    .sort((a, b) => b.boughtUsd - a.boughtUsd).slice(0, 10) : [];
  const count = holders ? holderChange(holders) : { holders: null, change: null };
  return {
    read: 'setup', readAt: at, from, to, trades: trades.length, complete, setupAt: at,
    flow1h: cleanFlow(trades, end - hour), flow6h: cleanFlow(trades, Date.parse(from)),
    entries, holders: count.holders, holderChange: count.change,
  };
}

/** Hold read: the setup's large entries with what each bought and sold since the previous read, and the reserve change. */
export function holdEvidence({ previous, trades, complete, from, to, reserveChange, at }: {
  previous: GoldenEvidence; trades: Trade[]; complete: boolean; from: string; to: string; reserveChange: number | null; at: string;
}): GoldenEvidence {
  const since = byWallet(trades, Date.parse(from));
  const entries = previous.entries.map((entry) => {
    const row = since.get(entry.wallet);
    return row ? { ...entry, boughtUsd: entry.boughtUsd + row.bought, soldUsd: entry.soldUsd + row.sold } : entry;
  });
  return { ...previous, read: 'hold', readAt: at, from, to, trades: trades.length, complete, entries, reserveChange };
}

/**
 * The six Golden checks on one observation. `missing` lists checks without their input (no read, a partial read or no
 * holder series); a missing check never passes. A hold read keeps the setup's flow and holder figures.
 */
export function goldenChecksOf(score: number, metrics: Metrics) {
  const g = metrics.golden;
  const whole = !!g && g.complete || g?.read === 'hold';
  const edges = [flowEdge(g?.flow1h), flowEdge(g?.flow6h)];
  const share = twoWayShare(g?.flow6h);
  const missing = new Set<GoldenKey>();
  if (metrics.reserveUsd == null) missing.add('exit');
  if (!g || !whole || edges.some((edge) => edge == null)) missing.add('flow');
  if (!g || !whole || share == null) missing.add('twoWay');
  if (!g || !whole) missing.add('entries');
  if (g?.holderChange == null) missing.add('holders');
  const checks: Record<GoldenKey, boolean> = {
    signals: score <= m.golden.maxSignals,
    exit: (metrics.reserveUsd ?? 0) >= m.golden.minReserve,
    flow: !missing.has('flow') && [g!.flow1h!, g!.flow6h!].every((flow) => flow.buyUsd >= (1 + m.golden.flowEdge) * flow.sellUsd),
    twoWay: !missing.has('twoWay') && share! < m.golden.maxTwoWay,
    entries: !missing.has('entries') && g!.entries.filter(entryHolds).length >= m.golden.minEntries,
    holders: !missing.has('holders') && g!.holderChange! >= m.golden.holderGrowth,
  };
  return { checks, missing };
}

export const goldenKeys: GoldenKey[] = ['signals', 'exit', 'flow', 'twoWay', 'entries', 'holders'];

/** Cheap gate before any read: the checks that need no trades. A token that fails it cannot be a Golden Setup. */
export const goldenCandidate = (score: number, metrics: Metrics) =>
  score <= m.golden.maxSignals && (metrics.reserveUsd ?? 0) >= m.golden.minReserve && (metrics.trades.h24 ?? 0) >= m.minTrades24h;

/**
 * The confirmation at the next snapshot, repeated at each later one: a whole hold read, at least `minEntries` large
 * entries still holding, and a reserve no more than `reserveDrop` below the previous reading. Reasons are failure keys.
 */
export function goldenHold(metrics: Metrics) {
  const g = metrics.golden;
  const failed: ('read' | 'entries' | 'reserve')[] = [];
  if (!g || g.read !== 'hold' || !g.complete) failed.push('read');
  const held = g?.entries.filter(entryHolds).length ?? 0;
  if (g && held < m.golden.minEntries) failed.push('entries');
  if (g?.reserveChange == null || g.reserveChange < -m.golden.reserveDrop) failed.push('reserve');
  return { ok: !failed.length, failed, held, entries: g?.entries.length ?? 0 };
}
