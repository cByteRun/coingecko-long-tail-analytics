import { methodology as m, states } from './methodology.ts';
import { walletSides } from './participants.ts';
import type { DurabilityLevel, ExitLevel, FourReads, LiquidityFlow, Metrics, OutcomeTable, ReadMark, State } from './types.ts';

/**
 * Four reads of a token, docs/METHODOLOGY.md#four-reads: the Token Autopsy decision strip in one row, so Token Screener,
 * Wallet Check and Market Pulse read every token by the same four questions. Who trades it (CoinGecko 24h wallet sides),
 * is liquidity entering or leaving (Liquidity Flow), what came of tokens in this state and depth band a day on, and does
 * the state hold (State Durability). Each read is good, neutral or risk; counts of readings, never a probability.
 */

/** Depth band of a reserve: the `positionProbeUsd` reference position against it, as Exit Capacity reads it. */
export function depthBand(reserve: number | null | undefined): ExitLevel {
  if (reserve == null || !Number.isFinite(reserve) || reserve <= 0) return 'Unknown';
  const share = m.positionProbeUsd / reserve;
  return share <= m.exit.high ? 'High' : share <= m.exit.medium ? 'Medium' : 'Low';
}

const quiet = (state: State) => state === 'Dormant' || state === 'Unknown';

/** Tokens of `state` (and `band`, when given) by their state a day on, summed over the table. */
export function outcomeOf(table: OutcomeTable | null | undefined, state: State, band?: ExitLevel) {
  const to = Object.fromEntries(states.map((item) => [item, 0])) as Record<State, number>;
  for (const row of table?.rows ?? []) if (row.from === state && (!band || row.band === band)) to[row.to] += row.n;
  const n = states.reduce((sum, item) => sum + to[item], 0);
  const faded = states.filter((item) => item !== state && quiet(item)).reduce((sum, item) => sum + to[item], 0);
  return { n, to, faded, kept: to[state] };
}

export function fourReads(row: {
  state: State | null; metrics?: Pick<Metrics, 'wallets' | 'buyers24h' | 'sellers24h' | 'reserveUsd'> | null;
  liquidity?: Pick<LiquidityFlow, 'level' | 'lp'> | null; durability?: DurabilityLevel | null;
}, table: OutcomeTable | null | undefined): FourReads {
  const sides = row.metrics ? walletSides(row.metrics) : null;
  const who: ReadMark = !sides ? 'unread' : sides.both >= m.signals.cycling ? 'risk' : sides.buyOnly >= m.accumulation.buyOnly ? 'good' : 'neutral';
  const flow = row.liquidity;
  const liquidity: ReadMark = !flow || flow.level === 'Unknown' ? 'unread'
    : flow.lp === 'removed' || flow.level === 'Outflow' ? 'risk' : flow.level === 'Inflow' ? 'good' : 'neutral';
  let dayLater: ReadMark = 'unread';
  let faded: FourReads['faded'] = null;
  if (row.state && table) {
    const band = depthBand(row.metrics?.reserveUsd);
    const own = outcomeOf(table, row.state, band);
    const all = outcomeOf(table, row.state);
    const base = own.n >= m.confirmMin ? { ...own, band } : all.n >= m.confirmMin ? { ...all, band: null } : null;
    if (base) {
      faded = { n: base.n, k: base.faded, band: base.band };
      const share = base.faded / base.n;
      dayLater = quiet(row.state) ? 'risk' : share >= m.regime.fadeHigh ? 'risk' : share <= m.regime.fadeLow ? 'good' : 'neutral';
    } else if (quiet(row.state)) dayLater = 'risk';
  }
  const level = row.durability;
  const hold: ReadMark = !level || level === 'Unknown' ? 'unread' : level === 'Unsettled' ? 'risk' : level === 'New' ? 'neutral' : 'good';
  const marks = [who, liquidity, dayLater, hold];
  const read = marks.filter((mark) => mark !== 'unread').length;
  const risks = marks.filter((mark) => mark === 'risk').length;
  const goods = marks.filter((mark) => mark === 'good').length;
  const verdict = read < m.regime.minReads ? 'unread' : risks >= m.regime.riskMarks ? 'risk' : !risks && goods >= m.regime.steadyMarks ? 'steady' : 'watch';
  return { who, liquidity, dayLater, hold, verdict, faded };
}
