import { eq } from 'drizzle-orm';
import { methodology } from '../../shared/methodology.ts';
import type { Autopsy, Candle, EvidenceItem, LiquidityEvent, Metrics, State, TokenRow, Trade } from '../../shared/types.ts';
import { cg, num, solana, sourceMode } from '../coingecko.ts';
import { db } from '../db/client.ts';
import { tokens } from '../db/schema.ts';
import { scoreOf, walletConcentration, zombieSignals } from '../detectors/zombie.ts';
import { constants, nearest, rates, stateShort } from '../copy/narratives.ts';
import { join, say, slot, type Slots } from '../copy/render.ts';
import { classify } from '../lifecycle/classify.ts';
import { latestSnapshot, meta, recentTransitions, rowsOf, tokenHistory } from '../store.ts';
import { launchpadOf, normalizeList, sectorOf } from '../universe/pools.ts';

const usd = (value: number) => '$' + new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

export class NotFound extends Error {}

/** A token outside the cohort is read live and classified without history. */
async function liveRow(mint: string): Promise<TokenRow> {
  const list = normalizeList(await cg(`${solana}/tokens/${mint}/pools`, { include: 'base_token,dex', page: 1 }, 10 * 60000))
    .filter((pool) => pool.mint === mint)
    .sort((a, b) => (b.metrics.reserveUsd ?? 0) - (a.metrics.reserveUsd ?? 0));
  const main = list[0];
  if (!main) throw new NotFound('No Solana pools for this mint.');
  const now = new Date();
  const result = classify(main.metrics, null, main.poolCreatedAt, now.getTime(), `${mint}|${now.toISOString().slice(0, 13)}`);
  const row: TokenRow = {
    mint, pool: main.pool, symbol: main.symbol, name: main.name, image: main.image, dex: main.dex,
    launchpad: launchpadOf(mint, main.dex), sector: 'Unclassified', poolCreatedAt: main.poolCreatedAt,
    firstSeenAt: new Date().toISOString(), sources: [], trendingRank: null, metrics: main.metrics, previousState: null,
    changedAt: null, ...result, reason: '',
  };
  row.reason = stateShort(row);
  return row;
}

async function tradesOf(pool: string): Promise<Trade[]> {
  const response = await cg(`${solana}/pools/${pool}/trades`, {}, 5 * 60000);
  return (response?.data ?? []).map(({ attributes: a }: any) => ({
    at: a.block_timestamp, kind: a.kind === 'sell' ? 'sell' : 'buy', usd: num(a.volume_in_usd) ?? 0,
    wallet: a.tx_from_address, tx: a.tx_hash,
  })).filter((trade: Trade) => trade.wallet && trade.usd > 0);
}

async function candlesOf(pool: string, aggregate = 4, limit = 42): Promise<Candle[]> {
  const response = await cg(`${solana}/pools/${pool}/ohlcv/hour`, { aggregate, limit, currency: 'usd' }, 10 * 60000);
  return (response?.data?.attributes?.ohlcv_list ?? [])
    .map(([t, o, h, l, c, v]: number[]) => ({ t: t * 1000, o, h, l, c, v }))
    .sort((a: Candle, b: Candle) => a.t - b.t);
}

async function liquidityEvents(pool: string, history: { asOf: Date; metrics: Metrics }[]): Promise<LiquidityEvent[]> {
  if (sourceMode() === 'pro') {
    try {
      const response = await cg(`${solana}/pools/${pool}/liquidity_events`, {}, 30 * 60000);
      return (response?.data ?? []).slice(0, 12).map(({ attributes: a }: any) => ({
        at: a.block_timestamp, kind: a.kind,
        usd: (num(a.base_token_amount) ?? 0) * (num(a.base_token_price_in_usd) ?? 0) + (num(a.quote_token_amount) ?? 0) * (num(a.quote_token_price_in_usd) ?? 0),
        after: null, source: 'coingecko', tx: a.tx_hash ?? null,
      }));
    } catch { /* fall back to reserve changes between snapshots */ }
  }
  const events: LiquidityEvent[] = [];
  for (let index = 1; index < history.length; index++) {
    const before = history[index - 1].metrics.reserveUsd;
    const after = history[index].metrics.reserveUsd;
    if (!before || after == null || Math.abs(after / before - 1) < methodology.liquidityEvent) continue;
    events.push({ at: history[index].asOf.toISOString(), kind: after > before ? 'add' : 'remove', usd: after - before, after, source: 'snapshots', tx: null });
  }
  return events.reverse().slice(0, 12);
}

/** Trade sizes that repeat: rounded to two significant digits, the most common size and its share of trades. */
function repeating(trades: Trade[]) {
  const round = (value: number) => Number(value.toPrecision(2));
  const counts = new Map<number, number>();
  for (const trade of trades) counts.set(round(trade.usd), (counts.get(round(trade.usd)) ?? 0) + 1);
  const [size, count] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  const found = count >= methodology.repeatMin;
  const isRepeat = (value: number) => size != null && found && Math.abs(value - size) <= size * methodology.repeatBand;
  return {
    size: found ? size : null,
    count: found ? trades.filter((trade) => isRepeat(trade.usd)).length : 0,
    share: trades.length && found ? trades.filter((trade) => isRepeat(trade.usd)).length / trades.length : null,
    series: [...trades].reverse().map((trade) => ({ t: Date.parse(trade.at), usd: trade.usd, repeat: isRepeat(trade.usd) })),
  };
}

/** Outlook: which threshold moves the state next, with the current value. */
function watch(state: State, metrics: Metrics, signals: Autopsy['token']['signals'], seed: string) {
  const close = nearest(signals);
  const slots: Slots = {
    ...constants,
    signal: slot.text(close?.label.toLowerCase()),
    signal_ratio: slot.x(close ? close.value! / close.threshold : null),
    rate_ratio: slot.x(rates(metrics).rateRatio),
    trades_24h: slot.count(metrics.trades.h24),
  };
  const code = state === 'Alive' && !close ? 'STATE_ALIVE_CLEAR' : `STATE_${state.toUpperCase()}`;
  return say(code, 'autopsy_watch', slots, seed) ?? '';
}

export async function autopsy(mint: string): Promise<Autopsy> {
  const snapshot = await latestSnapshot();
  const info = await meta(snapshot);
  const rows = snapshot ? await rowsOf(snapshot.id) : [];
  const token = rows.find((row) => row.mint === mint) ?? await liveRow(mint);
  const database = await db();
  const [stored] = await database.select().from(tokens).where(eq(tokens.mint, mint));
  let details = stored?.info as any;
  if (!details) {
    try {
      const a = (await cg(`${solana}/tokens/${mint}/info`, {}, 6 * 3600000))?.data?.attributes ?? {};
      details = { categories: a.categories ?? [], description: a.description, holders: a.holders, gtScore: a.gt_score, websites: a.websites ?? [] };
      if (token.sector === 'Unclassified') token.sector = sectorOf(details.categories, token.launchpad);
      if (!token.image && a.image_url !== 'missing.png') token.image = a.image_url ?? null;
    } catch { details = null; }
  }

  const [trades, candles, history] = await Promise.all([
    tradesOf(token.pool).catch(() => [] as Trade[]),
    candlesOf(token.pool).catch(() => [] as Candle[]),
    tokenHistory(mint),
  ]);
  const signals = zombieSignals(token.metrics, trades);
  const score = scoreOf(signals);
  const wallets = walletConcentration(trades);
  const reserve = token.metrics.reserveUsd;

  // Exit Capacity: holder position against the pool reserve.
  const seed = `${mint}|${info.asOf ?? 'live'}`;
  let holderValue: number | null = null;
  let holderBasis = say('EXIT_BASIS_NONE', 'exit_basis', {}, seed)!;
  const cap = token.metrics.marketCapUsd ?? token.metrics.fdvUsd;
  if (sourceMode() === 'pro') {
    try {
      const top = (await cg(`${solana}/tokens/${mint}/top_holders`, { holders: 10 }, 3600000))?.data?.attributes?.holders ?? [];
      const largest = top.find((holder: any) => !String(holder.label ?? '').toLowerCase().includes('pool')) ?? top[0];
      if (largest) {
        holderValue = num(largest.value) ?? (num(largest.percentage) != null && cap ? num(largest.percentage)! / 100 * cap : null);
        holderBasis = say('EXIT_BASIS_TOP', 'exit_basis', { supply_share: slot.pct(num(largest.percentage) == null ? null : num(largest.percentage)! / 100) }, seed) ?? holderBasis;
      }
    } catch { /* fall back to the holder distribution */ }
  }
  const top10 = num(details?.holders?.distribution_percentage?.top_10);
  if (holderValue == null && top10 != null && cap) {
    holderValue = (top10 / 100) * cap / 10;
    holderBasis = say('EXIT_BASIS_TOP10', 'exit_basis', { supply_share: slot.pct(top10 / 100) }, seed) ?? holderBasis;
  }
  const ratio = holderValue != null && reserve ? holderValue / reserve : null;
  const level = ratio == null ? 'Unknown' : ratio <= methodology.exit.high ? 'High' : ratio <= methodology.exit.medium ? 'Medium' : 'Low';
  const exitSlots: Slots = { ...constants, share: slot.pct(ratio), basis: slot.text(holderBasis), holder_usd: slot.usd(holderValue), reserve_usd: slot.usd(reserve) };
  const exitCode = `EXIT_${level.toUpperCase()}`;
  const exitHeadline = say(exitCode, 'exit_headline', exitSlots, seed) ?? '';
  const exitText = say(exitCode, 'autopsy_exit', exitSlots, seed) ?? say('EXIT_UNKNOWN', 'autopsy_exit', exitSlots, seed) ?? '';

  const moves = await recentTransitions(20, undefined, mint);
  const timeline: Autopsy['timeline'] = [];
  if (token.poolCreatedAt) timeline.push({ state: 'Launch', at: token.poolCreatedAt });
  const firstState = history[0];
  if (firstState) timeline.push({ state: firstState.state as State, at: firstState.asOf.toISOString() });
  for (const move of [...moves].reverse()) timeline.push({ state: move.to, at: move.at });
  if (!firstState) timeline.push({ state: token.state, at: info.asOf ?? new Date().toISOString() });

  const liquidity = await liquidityEvents(token.pool, history.map((row) => ({ asOf: row.asOf, metrics: row.metrics as Metrics })));
  const evidence: EvidenceItem[] = [
    ...moves.map((move): EvidenceItem => ({ at: move.at, kind: 'State Transition', detail: `Moved ${move.from} → ${move.to}: ${move.reason}`, source: 'Token Pulse', url: null })),
    ...liquidity.map((event): EvidenceItem => ({
      at: event.at, kind: event.kind === 'add' ? 'Liquidity Add' : 'Liquidity Remove',
      detail: `${event.usd >= 0 ? '+' : '−'}${usd(Math.abs(event.usd))} ${event.kind === 'add' ? 'added to' : 'removed from'} pool${event.source === 'snapshots' ? ' (reserve change between snapshots)' : ''}`,
      source: event.tx ? 'Solscan' : 'Token Pulse', url: event.tx ? `https://solscan.io/tx/${event.tx}` : null,
    })),
    ...[...trades].sort((a, b) => b.usd - a.usd).slice(0, 4).map((trade): EvidenceItem => ({
      at: trade.at, kind: trade.kind === 'sell' ? 'Large Sell' : 'Large Buy',
      detail: `${usd(trade.usd)} ${trade.kind} by ${trade.wallet.slice(0, 4)}…${trade.wallet.slice(-4)}`,
      source: 'Solscan', url: `https://solscan.io/tx/${trade.tx}`,
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 8);

  const first = candles[0];
  const last = candles.at(-1);
  const priceChange7d = first && last && first.o > 0 ? last.c / first.o - 1 : null;
  const recentVolume = candles.slice(-6).reduce((sum, candle) => sum + candle.v, 0);
  const priorVolume = candles.slice(-12, -6).reduce((sum, candle) => sum + candle.v, 0);
  const firstReserve = history.find((row) => (row.metrics as Metrics).reserveUsd)?.metrics as Metrics | undefined;
  const hits = signals.filter((signal) => signal.hit);
  const repeat = repeating(trades);
  const why = join([
    say('AUTOPSY_STATE', 'autopsy_why', { ticker: slot.ticker(token.symbol || token.mint.slice(0, 6)), state: slot.text(token.state), as_of: slot.time(info.asOf) }, seed),
    token.why,
    trades.length
      ? say('AUTOPSY_SAMPLE', 'autopsy_why', { ...constants, sample_n: slot.count(trades.length), score: slot.count(score) }, seed)
      : say('COV_NO_TRADE_SAMPLE', 'autopsy_why', {}, seed),
    repeat.share ? say('AUTOPSY_REPEATING', 'autopsy_why', { repeat_share: slot.pct(repeat.share), repeat_size: slot.usd(repeat.size) }, seed) : null,
    score >= methodology.zombieScore && token.state !== 'Zombie' ? say('NOTE_ZOMBIE', 'autopsy_why', {}, seed) : null,
  ]);

  return {
    meta: info,
    token: { ...token, signals, score },
    info: {
      description: details?.description ?? null, holders: details?.holders?.count ?? null, top10Share: top10,
      gtScore: details?.gtScore ?? null, websites: details?.websites ?? [],
    },
    priceChange7d,
    marketCapChange7d: priceChange7d,
    reserveChange: firstReserve?.reserveUsd && reserve ? reserve / firstReserve.reserveUsd - 1 : null,
    volumeChange: priorVolume > 0 ? recentVolume / priorVolume - 1 : null,
    holdersChange: null,
    timeline,
    candles,
    reserveHistory: history.filter((row) => (row.metrics as Metrics).reserveUsd != null)
      .map((row) => ({ t: row.asOf.getTime(), reserve: (row.metrics as Metrics).reserveUsd! })),
    trades: { window: 'last 300 trades, 24h', count: trades.length, sample: trades.slice(0, 50) },
    repeating: repeat,
    wallets: { top: wallets.top.slice(0, 5).map(({ wallet, volume, share, trades: count }) => ({ wallet, volume, share, trades: count })), top5Share: wallets.top5Share, top5Volume: wallets.top5Volume },
    liquidity,
    exit: {
      level, reserveUsd: reserve, holderValueUsd: holderValue, holderBasis, shareOfReserve: ratio,
      buffer2x: holderValue != null ? holderValue * 2 : null, headline: exitHeadline, text: exitText,
    },
    narrative: { why },
    evidence,
    summary: [
      { title: `Why it's ${token.state}:`, text: join([token.why, hits.length && score !== token.score
        ? say('AUTOPSY_SAMPLE', 'autopsy_why', { ...constants, sample_n: slot.count(trades.length), score: slot.count(score) }, `${seed}|summary`) : null]) },
      { title: `Risk: ${{ Unknown: 'Unknown', Low: 'High', Medium: 'Medium', High: 'Low' }[level]}.`, text: join([exitHeadline, exitText]) },
      { title: 'Outlook:', text: watch(token.state, token.metrics, signals, seed) },
    ],
  };
}

/** Light chart for the Screener side panel: hourly candles for 48h and reserve history from snapshots. */
export async function tokenChart(mint: string, pool: string) {
  const [candles, history] = await Promise.all([candlesOf(pool, 1, 48).catch(() => [] as Candle[]), tokenHistory(mint)]);
  return {
    candles,
    reserveHistory: history.filter((row) => (row.metrics as Metrics).reserveUsd != null && row.asOf.getTime() >= Date.now() - 48 * 3600000)
      .map((row) => ({ t: row.asOf.getTime(), reserve: (row.metrics as Metrics).reserveUsd! })),
  };
}
