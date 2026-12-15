import { methodology as m } from '../../shared/methodology.ts';
import type { FlowRow, HeatKey, HotRow, TokenRow } from '../../shared/types.ts';
import { say, slot } from '../copy/render.ts';

/**
 * Hot by liquidity, docs/METHODOLOGY.md#hot-by-liquidity. Five heat signals counted on one snapshot row: price, trading
 * pace, buyers over sellers, wallet breadth and liquidity inflow. A token is read only when its pool is backed: the flow
 * was read, it is not an Outflow, no LP was removed and the reserve is at least `heat.minReserve`. The count is a
 * number of signals, not a forecast, and no state rule reads it: a Zombie token can be hot, and the text says so.
 */

const ratio = (a: number | null | undefined, b: number | null | undefined) => (a != null && b != null && b > 0 ? a / b : null);

export function heatSignals(row: TokenRow): HotRow['signals'] {
  const h = m.heat;
  const metrics = row.metrics;
  const flow = row.liquidity;
  // CoinGecko gives the 24h price change in percent.
  const price = metrics.priceChange24h == null ? null : metrics.priceChange24h / 100;
  const pace = ratio(metrics.volume.h1 != null ? metrics.volume.h1 * 24 : null, metrics.volume.h24);
  const buyers = ratio(metrics.buyers24h, metrics.sellers24h);
  const signal = (key: HeatKey, value: number | null, cutoff: number, hit = value != null && value >= cutoff) => ({ key, value, cutoff, hit });
  return [
    signal('price', price, h.price),
    signal('pace', pace, h.pace),
    signal('buyers', buyers, h.buyers),
    signal('wallets', metrics.wallets.h24, h.wallets),
    signal('inflow', flow?.change ?? null, m.liquidityFlow.move, flow?.level === 'Inflow' || flow?.lp === 'added'),
  ];
}

/** The pool behind the heat: a read flow that is not an Outflow, no LP removal, and a reserve worth reading. */
export const heatBacked = (row: TokenRow) => !!row.liquidity && row.state !== 'Unknown' && row.liquidity.level !== 'Unknown'
  && row.liquidity.level !== 'Outflow' && row.liquidity.lp !== 'removed' && (row.metrics.reserveUsd ?? 0) >= m.heat.minReserve;

const label: Record<HeatKey, string> = { price: 'price', pace: 'pace', buyers: 'buyers', wallets: 'wallets', inflow: 'inflow' };

/** Hot rows of one snapshot, most signals first, then the larger reserve change, then the larger 24h volume. */
export function hotRows(rows: TokenRow[], toFlowRow: (row: TokenRow) => FlowRow, seed: string) {
  const backed = rows.filter(heatBacked);
  const hot = backed.map((row) => ({ row, signals: heatSignals(row) }))
    .map((item) => ({ ...item, fired: item.signals.filter((signal) => signal.hit).length }))
    .filter((item) => item.fired >= m.heat.minSignals)
    .sort((a, b) => b.fired - a.fired || (b.row.liquidity!.change ?? 0) - (a.row.liquidity!.change ?? 0) || (b.row.metrics.volume.h24 ?? 0) - (a.row.metrics.volume.h24 ?? 0));
  const out: HotRow[] = hot.slice(0, m.heat.rows).map(({ row, signals, fired }) => {
    const metrics = row.metrics;
    const turnover = ratio(metrics.volume.h24, metrics.reserveUsd);
    const rowSeed = `${seed}|${row.mint}`;
    const named = signals.filter((signal) => signal.hit).map((signal) => label[signal.key]).join(', ');
    const zombieLike = row.state === 'Zombie' || row.state === 'Declining' || row.state === 'Dormant';
    const text = [
      say('HOT_SIGNALS', 'liquidity_hot', {
        fired: slot.count(fired), of: slot.count(signals.length), named: slot.text(named),
        price: slot.change(metrics.priceChange24h == null ? null : metrics.priceChange24h / 100), wallets: slot.count(metrics.wallets.h24),
        before: slot.usd(row.liquidity!.reserveBefore), after: slot.usd(row.liquidity!.reserveNow), flow_change: slot.change(row.liquidity!.change),
      }, rowSeed),
      zombieLike
        ? say('HOT_STATE_WARN', 'liquidity_hot', { state: slot.text(row.state), score: slot.count(row.score), of: slot.count(m.signalCount), turnover: slot.x(turnover) }, rowSeed)
        : say('HOT_STATE_OK', 'liquidity_hot', { state: slot.text(row.state), score: slot.count(row.score), of: slot.count(m.signalCount), turnover: slot.x(turnover) }, rowSeed),
    ].filter((line): line is string => !!line);
    return {
      ...toFlowRow(row), signals, fired, priceChange24h: metrics.priceChange24h == null ? null : metrics.priceChange24h / 100, volume24h: metrics.volume.h24, reserveUsd: metrics.reserveUsd,
      turnover, buyers: metrics.buyers24h, sellers: metrics.sellers24h, score: row.score, text,
    };
  });
  const text = [backed.length
    ? say(hot.length ? 'HOT_MAP' : 'HOT_MAP_NONE', 'liquidity_hot', { hot: slot.count(hot.length), read: slot.count(backed.length), min: slot.count(m.heat.minSignals), of: slot.count(m.heat.signals) }, seed)
    : say('HOT_MAP_UNREAD', 'liquidity_hot', {}, seed)].filter((line): line is string => !!line);
  return { count: hot.length, read: backed.length, rows: out, text };
}
