import { methodology as m } from '../../shared/methodology.ts';
import type { Candle, PoolActivity } from '../../shared/types.ts';
import { say, slot } from '../copy/render.ts';

/**
 * Pool Migration, docs/METHODOLOGY.md#pool-migration. When a token's main pool loses activity, the trading may have
 * stopped or moved to another pool of the same token. Hourly CoinGecko volume of up to `pools.compare` pools is summed
 * over two windows of equal length, before and after the split (the last move, else `pools.windowMaxHours` ago).
 * The hour holding the split and the current, unfinished hour are left out. An hour without a candle counts as no volume.
 */
const hour = 3600000;

export interface PoolInput {
  pool: string; dex: string; main: boolean; reserveUsd: number | null; candles: Candle[];
}

export function poolActivity({ pools, moveAt, now, seed, archived = false }: {
  pools: PoolInput[];
  /** A stored snapshot other than the newest: pools are not read for it, so no comparison is made. */
  archived?: boolean;
  /** The last move into the current state, or null. */
  moveAt: string | null;
  now: number;
  seed: string;
}): PoolActivity {
  const nowHour = Math.floor(now / hour) * hour;
  const split = moveAt ? Math.floor(Date.parse(moveAt) / hour) * hour : nowHour - m.pools.windowMaxHours * hour;
  const afterFrom = moveAt ? split + hour : split;
  const length = Math.min(m.pools.windowMaxHours, Math.floor((nowHour - afterFrom) / hour));
  const sum = (candles: Candle[], from: number, to: number) => candles.filter((c) => c.t >= from && c.t < to).reduce((total, c) => total + (c.v ?? 0), 0);
  const usable = length >= m.pools.windowMinHours;
  const beforeFrom = split - length * hour;
  const rows = pools.map((pool) => ({
    pool: pool.pool, dex: pool.dex, main: pool.main, reserveUsd: pool.reserveUsd,
    before: usable ? sum(pool.candles, beforeFrom, split) : null,
    after: usable ? sum(pool.candles, afterFrom, afterFrom + length * hour) : null,
    series: pool.candles.filter((c) => c.t >= beforeFrom && c.t < afterFrom + Math.max(length, 0) * hour).map((c) => ({ t: c.t, v: c.v ?? 0 })),
  }));
  const totalBefore = rows.reduce((total, row) => total + (row.before ?? 0), 0);
  const totalAfter = rows.reduce((total, row) => total + (row.after ?? 0), 0);
  const withShares = rows.map((row) => ({
    ...row,
    shareBefore: usable && totalBefore > 0 ? row.before! / totalBefore : null,
    shareAfter: usable && totalAfter > 0 ? row.after! / totalAfter : null,
  }));
  const main = withShares.find((row) => row.main) ?? null;
  // The main pool's share change; the state reads the main pool, so a shift into or out of it moves the state alone.
  const mainShift = main?.shareBefore != null && main.shareAfter != null ? main.shareAfter - main.shareBefore : 0;
  const others = withShares.filter((row) => !row.main && row.shareBefore != null && row.shareAfter != null);
  const shift = (row: typeof others[number]) => row.shareAfter! - row.shareBefore!;
  // The other pool on the far side of the shift: the largest gainer when the main pool lost share, else the largest loser.
  const other = [...others].sort((a, b) => (mainShift < 0 ? shift(b) - shift(a) : shift(a) - shift(b)))[0] ?? null;

  const verdict: PoolActivity['verdict'] = !pools.length ? 'none'
    : !usable ? 'too_soon'
    : totalBefore === 0 && totalAfter === 0 ? 'none'
    : pools.length === 1 ? 'single'
    : mainShift <= -m.pools.shiftMin ? 'moved_out'
    : mainShift >= m.pools.shiftMin ? 'moved_in'
    : totalBefore > 0 && totalAfter / totalBefore - 1 <= -m.pools.fadeMin ? 'faded'
    : 'held';

  const name = (row: { dex: string; pool: string } | null) => (row ? `${row.dex} ${row.pool.slice(0, 4)}…${row.pool.slice(-4)}` : null);
  const splitAt = new Date(split).toISOString();
  const shared = {
    hours: slot.count(length), at: slot.time(splitAt), pools: slot.count(pools.length),
    before: slot.usd(totalBefore), after: slot.usd(totalAfter), change: slot.change(totalBefore > 0 ? totalAfter / totalBefore - 1 : null),
    main_pool: slot.text(name(main)), main_before: slot.pct(main?.shareBefore), main_after: slot.pct(main?.shareAfter),
    other_pool: slot.text(name(other)), other_before: slot.pct(other?.shareBefore), other_after: slot.pct(other?.shareAfter),
    main_change: slot.change(main?.before ? main.after! / main.before - 1 : null),
  };
  const code = archived ? 'COV_POOLS_ARCHIVED' : {
    moved_out: 'POOLS_MOVED_OUT', moved_in: 'POOLS_MOVED_IN', faded: 'POOLS_FADED', held: 'POOLS_HELD', single: 'POOLS_SINGLE', too_soon: 'COV_POOLS_TOO_SOON', none: 'COV_POOLS_NONE',
  }[verdict];
  const text: string[] = [];
  const lead = say(code, 'autopsy_pools', { ...shared, at: archived ? slot.time(new Date(now)) : shared.at }, seed);
  if (lead) text.push(lead);
  // The one-line brief for the first block; without a comparison it is the coverage line itself.
  const briefCode = archived ? undefined : { moved_out: 'POOLS_BRIEF_MOVED_OUT', moved_in: 'POOLS_BRIEF_MOVED_IN', faded: 'POOLS_BRIEF_FADED', held: 'POOLS_BRIEF_HELD', single: 'POOLS_BRIEF_SINGLE' }[verdict as string];
  const brief = briefCode ? say(briefCode, 'autopsy_pools', shared, seed) : lead;

  // Depth across pools: the same probe position against the main pool's reserve and against every listed pool's.
  const mainReserve = main?.reserveUsd ?? null;
  const allReserve = pools.reduce((total, pool) => total + (pool.reserveUsd ?? 0), 0) || null;
  const depth = {
    mainReserve, allReserve,
    mainShare: mainReserve ? m.positionProbeUsd / mainReserve : null,
    allShare: allReserve ? m.positionProbeUsd / allReserve : null,
  };
  if (pools.length > 1 && mainReserve && allReserve && allReserve >= mainReserve * m.pools.depthMin) {
    const line = say('POOLS_DEPTH', 'autopsy_pools', {
      pools: slot.count(pools.length), all_reserve: slot.usd(allReserve), main_reserve: slot.usd(mainReserve),
      multiple: slot.x(allReserve / mainReserve), probe: slot.usd(m.positionProbeUsd),
      all_share: slot.pct(depth.allShare), main_share: slot.pct(depth.mainShare),
    }, seed);
    if (line) text.push(line);
  }
  return {
    pools: withShares,
    window: { split: splitAt, move: !!moveAt, hours: usable ? length : null, totalBefore: usable ? totalBefore : null, totalAfter: usable ? totalAfter : null, cut: new Date(nowHour).toISOString(), archived },
    verdict, depth, text, brief: brief || null,
    mainChange: usable && main?.before ? main.after! / main.before - 1 : null,
    totalChange: usable && totalBefore > 0 ? totalAfter / totalBefore - 1 : null,
  };
}
