import { methodology as m } from '../../shared/methodology.ts';
import type { TopTraders, Trade } from '../../shared/types.ts';
import { say, slot } from '../copy/render.ts';

/** A row of CoinGecko `tokens/{mint}/top_holders`, as read. */
interface HolderRow { address?: string; rank?: number; label?: string | null; percentage?: string | number | null; value?: string | number | null }

const num = (value: unknown) => {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

/**
 * Top traders in the window, docs/METHODOLOGY.md#top-traders-in-the-window: the wallets with the most USD volume in the
 * trades Token Autopsy read, with what each bought and sold there, matched to CoinGecko's ten largest holders now.
 * Describes observed trading: it names no role and reads no profit, since CoinGecko `top_traders` is not available.
 */
export function topTraders({ trades, holders, read, seed, reserveUsd = null }: {
  trades: Trade[];
  /** CoinGecko `top_holders` rows (Analyst key), or null without them. */
  holders: HolderRow[] | null;
  /** How the trades were read: the whole window, or a sample. */
  read: { source: 'window' | 'sample'; complete: boolean } | null;
  seed: string;
  /** Main-pool reserve at the snapshot, for the large-entry group of the Golden rule. */
  reserveUsd?: number | null;
}): TopTraders {
  const key = `${seed}|traders`;
  if (!trades.length) {
    const text = [say('TRADERS_NONE', 'autopsy_traders', {}, key)].filter((line): line is string => !!line);
    return { window: null, rows: [], holdersRead: holders != null, text, kinds: text.map(() => 'caveat' as const) };
  }
  const byWallet = new Map<string, { bought: number; sold: number; buys: number; sells: number }>();
  for (const trade of trades) {
    const row = byWallet.get(trade.wallet) ?? { bought: 0, sold: 0, buys: 0, sells: 0 };
    if (trade.kind === 'buy') { row.bought += trade.usd; row.buys++; } else { row.sold += trade.usd; row.sells++; }
    byWallet.set(trade.wallet, row);
  }
  const volume = trades.reduce((sum, trade) => sum + trade.usd, 0);
  const holderOf = new Map((holders ?? []).filter((holder) => holder.address).map((holder) => [holder.address!, holder]));
  const rows = [...byWallet]
    .sort((a, b) => (b[1].bought + b[1].sold) - (a[1].bought + a[1].sold))
    .slice(0, m.traders.rows)
    .map(([wallet, row]) => {
      const holder = holderOf.get(wallet);
      const net = row.bought - row.sold;
      const side: 'buy' | 'sell' | 'even' = Math.abs(net) <= m.traders.evenShare * (row.bought + row.sold) ? 'even' : net > 0 ? 'buy' : 'sell';
      // Groups of the Golden rule, by what the wallet did in this window: a large entry still held, or both sides.
      const entry = !!reserveUsd && row.bought >= m.golden.entryShare * reserveUsd && row.sold <= (1 - m.golden.holdConviction) * row.bought;
      const group: 'entry' | 'twoWay' | null = entry ? 'entry' : row.buys > 0 && row.sells > 0 ? 'twoWay' : null;
      return {
        wallet, boughtUsd: row.bought, soldUsd: row.sold, netUsd: net, side, group, buys: row.buys, sells: row.sells,
        share: volume > 0 ? (row.bought + row.sold) / volume : null,
        holder: holder ? { rank: num(holder.rank), label: holder.label ?? null, percentage: num(holder.percentage), valueUsd: num(holder.value) } : null,
      };
    });
  const times = trades.map((trade) => Date.parse(trade.at));
  const window = {
    from: new Date(Math.min(...times)).toISOString(), to: new Date(Math.max(...times)).toISOString(),
    trades: trades.length, wallets: byWallet.size, volumeUsd: volume,
    complete: read?.source === 'window' && read.complete,
  };
  const ranked = rows.reduce((sum, row) => sum + row.boughtUsd + row.soldUsd, 0);
  const slots = {
    n: slot.count(rows.length), trades: slot.count(trades.length), wallets: slot.count(byWallet.size),
    share: slot.pct(volume > 0 ? ranked / volume : null), volume: slot.usd(volume),
    net_buyers: slot.count(rows.filter((row) => row.side === 'buy').length), net_sellers: slot.count(rows.filter((row) => row.side === 'sell').length),
    even: slot.count(rows.filter((row) => row.side === 'even').length), even_share: slot.pct(m.traders.evenShare),
    even_volume: slot.pct(volume > 0 ? rows.filter((row) => row.side === 'even').reduce((sum, row) => sum + row.boughtUsd + row.soldUsd, 0) / volume : null),
    from: slot.time(window.from),
  };
  const held = rows.filter((row) => row.holder).length;
  const lines: [string | null, 'finding' | 'caveat'][] = [
    [say('TRADERS_TOP', 'autopsy_traders', slots, key), 'finding'],
    [say('TRADERS_SIDES', 'autopsy_traders', slots, key), 'finding'],
    [rows.some((row) => row.side === 'even') ? say('TRADERS_EVEN', 'autopsy_traders', slots, key) : null, 'finding'],
    [holders == null ? null : say(held ? 'TRADERS_HOLDERS' : 'TRADERS_HOLDERS_NONE', 'autopsy_traders', { holders: slot.count(held), n: slots.n }, key), 'finding'],
    [window.complete ? null : say('TRADERS_SAMPLE', 'autopsy_traders', slots, key), 'caveat'],
  ];
  const kept = lines.filter((line): line is [string, 'finding' | 'caveat'] => !!line[0]);
  return { window, rows, holdersRead: holders != null, text: kept.map(([line]) => line), kinds: kept.map(([, kind]) => kind) };
}
