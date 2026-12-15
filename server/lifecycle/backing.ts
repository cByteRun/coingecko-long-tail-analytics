import { methodology as m } from '../../shared/methodology.ts';
import type { AnswerTone, ExitLevel, LiquidityAnswer, LiquidityFlow, LiquidityVerdict, Metrics, TopTraders } from '../../shared/types.ts';
import { say, slot } from '../copy/render.ts';

/**
 * Answer cards, third question, docs/METHODOLOGY.md#answer-cards: does liquidity back the state? Joins readings the page
 * already shows (Liquidity Flow, the reserve against 24h volume, Exit Capacity of the reference position, the busiest
 * wallets of the trade window) by fixed rules. The first rule that applies sets the verdict. It names where USD entered
 * or left the pool and who traded, never why, and no state rule reads it.
 */
export interface BackingInput {
  ticker: string;
  flow: LiquidityFlow;
  metrics: Metrics;
  /** CoinGecko returned a liquidity removal for the move in focus (Questions to the move). */
  removedEvent: boolean;
  probe: ExitLevel | null;
  traders: TopTraders;
  seed: string;
}

const tone: Record<LiquidityVerdict, AnswerTone> = {
  'Not read': 'none', 'LP removed': 'weak', Draining: 'weak', 'Thin for its volume': 'watch', Filling: 'firm', 'Price-led': 'neutral', Steady: 'neutral',
};

export function backingVerdict(input: BackingInput): { verdict: LiquidityVerdict; code: string } {
  const { flow, metrics, removedEvent } = input;
  if (removedEvent || flow.lp === 'removed') return { verdict: 'LP removed', code: 'BACK_LP_REMOVED' };
  // On a constant-product pool a reserve move with depth inside ±`liquidityFlow.lpMove` is the price move, not USD added or taken.
  const priceLed = flow.price != null && flow.depth != null && Math.abs(flow.depth) < m.liquidityFlow.lpMove;
  if (flow.level === 'Outflow') return { verdict: 'Draining', code: priceLed ? 'BACK_OUTFLOW_PRICE' : 'BACK_OUTFLOW' };
  const turnover = metrics.reserveUsd && metrics.volume.h24 != null ? metrics.volume.h24 / metrics.reserveUsd : null;
  if (turnover != null && turnover >= m.signals.turnover) return { verdict: 'Thin for its volume', code: 'BACK_THIN' };
  if (flow.level === 'Unknown') return { verdict: 'Not read', code: 'BACK_UNREAD' };
  if (flow.lp === 'added' || (flow.level === 'Inflow' && !priceLed)) return { verdict: 'Filling', code: 'BACK_INFLOW' };
  if (flow.level === 'Inflow') return { verdict: 'Price-led', code: 'BACK_INFLOW_PRICE' };
  return { verdict: 'Steady', code: 'BACK_STEADY' };
}

export function liquidityAnswer(input: BackingInput): LiquidityAnswer {
  const { flow, metrics, traders } = input;
  const seed = `${input.seed}|answer|liquidity`;
  const { verdict, code } = backingVerdict(input);
  const turnover = metrics.reserveUsd && metrics.volume.h24 != null ? metrics.volume.h24 / metrics.reserveUsd : null;
  const window = flow.hours == null ? null : `${Math.round(flow.hours)}h`;
  const text = say(code, 'autopsy_answer', {
    ticker: slot.ticker(input.ticker), change: slot.change(flow.change), window: slot.text(window),
    before: slot.usd(flow.reserveBefore), after: slot.usd(flow.reserveNow ?? metrics.reserveUsd), depth: slot.change(flow.depth), price: slot.change(flow.price),
    turnover: slot.x(turnover), cutoff: slot.x(m.signals.turnover), volume: slot.usd(metrics.volume.h24),
  }, seed) ?? '';
  // The five busiest wallets of the trade window: net buyers against net sellers and their net USD. Observed sides only.
  const top = traders.rows.slice(0, 5);
  const net = top.reduce((sum, row) => sum + row.netUsd, 0);
  const share = top.reduce((sum, row) => sum + (row.share ?? 0), 0);
  const buyers = top.filter((row) => row.side === 'buy').length;
  const sellers = top.filter((row) => row.side === 'sell').length;
  const entries = top.filter((row) => row.group === 'entry').length;
  const wallets = top.length ? say(net >= 0 ? 'BACK_WALLETS_NET_BUY' : 'BACK_WALLETS_NET_SELL', 'autopsy_answer', {
    n: slot.count(top.length), buyers: slot.count(buyers), sellers: slot.count(sellers), net: slot.usd(Math.abs(net)), share: slot.pct(share || null),
    entries: slot.count(entries || null),
  }, `${seed}|wallets`) : say('BACK_WALLETS_NONE', 'autopsy_answer', {}, `${seed}|wallets`);
  const position = input.probe && input.probe !== 'Unknown'
    ? say('BACK_POSITION', 'autopsy_answer', { probe_usd: slot.usd(m.positionProbeUsd), probe: slot.text(input.probe), reserve: slot.usd(metrics.reserveUsd) }, `${seed}|position`)
    : null;
  return {
    verdict, code, tone: tone[verdict], text, wallets, position,
    figures: {
      reserveBefore: flow.reserveBefore, reserveNow: flow.reserveNow ?? metrics.reserveUsd, change: flow.change, hours: flow.hours,
      price: flow.price, depth: flow.depth, lp: flow.lp, turnover, volume24h: metrics.volume.h24,
      buyers: metrics.buyers24h, sellers: metrics.sellers24h,
      top: { wallets: top.length, buyers, sellers, netUsd: top.length ? net : null, share: top.length ? share : null },
    },
    proof: [
      { label: 'Liquidity Flow', anchor: 'liquidity-flow' }, { label: 'Top traders', anchor: 'top-traders' }, { label: 'Exit Capacity', anchor: 'exit-capacity' },
    ],
  };
}
