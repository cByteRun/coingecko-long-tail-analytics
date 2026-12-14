import { methodology as m } from '../../shared/methodology.ts';
import type { Metrics, State, StateMargins } from '../../shared/types.ts';
import { rates } from '../copy/narratives.ts';
import { say, slot, format, type Slot } from '../copy/render.ts';

/**
 * Margins to the next state, docs/METHODOLOGY.md#margins-to-the-next-state. For the current state, each rule that would
 * move the token at the next snapshot, with its value, its cutoff and the room left as a share of the cutoff.
 * The same rules and parameters as the classifier; the margin does not forecast which rule will fire.
 */
interface Rule { key: string; label: string; value: number | null; cutoff: number; slot: (value: number | null) => Slot | null; room: number | null }

const shown = (value: Slot | null) => (value ? format(value) : '—');
/** Rules that fire at the cutoff itself: Declining at or below the rate or drop, Zombie at the score. */
const firesAtCutoff = new Set(['decay', 'drop', 'zombie']);

export function stateMargins({ state, metrics, score, reserveHigh, seed }: {
  state: State; metrics: Metrics; score: number;
  /** Highest stored reserve of the last `reserveWindowHours` before this reading, or null. */
  reserveHigh: number | null;
  seed: string;
}): StateMargins {
  const { rate6, rate24, rateEarlier, walletShare } = rates(metrics);
  const ratio = rate6 != null && rate24 ? rate6 / rate24 : null;
  const reserveChange = reserveHigh && metrics.reserveUsd != null ? metrics.reserveUsd / reserveHigh - 1 : null;
  // Room: how far the value sits from its cutoff on the side that keeps the state, as a share of the cutoff.
  const above = (value: number | null, cutoff: number) => (value == null || cutoff === 0 ? null : (value - cutoff) / cutoff);
  const below = (value: number | null, cutoff: number) => (value == null || cutoff === 0 ? null : (cutoff - value) / cutoff);
  const rules: Rule[] = [];
  const zombie: Rule = { key: 'zombie', label: 'Zombie signals', value: score, cutoff: m.zombieScore, slot: slot.count, room: below(score, m.zombieScore) };
  const trades: Rule = { key: 'trades', label: 'Trades in 24h, Unknown below', value: metrics.trades.h24, cutoff: m.minTrades24h, slot: slot.count, room: above(metrics.trades.h24, m.minTrades24h) };
  const thin: Rule = { key: 'reserve', label: 'Reserve, Unknown below', value: metrics.reserveUsd, cutoff: m.minLifecycleReserve, slot: slot.usd, room: above(metrics.reserveUsd, m.minLifecycleReserve) };
  const drop: Rule = { key: 'drop', label: `Reserve against its ${m.reserveWindowHours}h high, Declining at`, value: reserveChange, cutoff: -m.reserveDrop, slot: slot.change, room: reserveChange == null ? null : (reserveChange + m.reserveDrop) / m.reserveDrop };
  if (state === 'Alive' || state === 'Golden') {
    rules.push(
      { key: 'decay', label: '6h rate ÷ 24h rate, Declining at or below', value: ratio, cutoff: m.declineRate, slot: slot.x, room: above(ratio, m.declineRate) },
      drop, zombie, trades, thin,
    );
  } else if (state === 'Reviving') {
    // Entry conditions of Reviving; the next reading needs a fresh rise or the token reads Alive or Declining.
    rules.push(
      { key: 'rise', label: '6h rate ÷ earlier 18h rate, Reviving from', value: rate6 != null && rateEarlier ? rate6 / rateEarlier : null, cutoff: m.revivalRate, slot: slot.x, room: rate6 != null && rateEarlier ? above(rate6 / rateEarlier, m.revivalRate) : null },
      { key: 'wallets', label: 'Wallets of the last 6h ÷ 24h, Reviving from', value: walletShare, cutoff: m.revivalWallets, slot: slot.pct, room: above(walletShare, m.revivalWallets) },
      zombie, trades,
    );
  } else if (state === 'Declining') {
    // Leaving Declining takes the 6h rate above `declineHoldRate` of the 24h rate, and the reserve within its drop.
    rules.push(
      { key: 'recover', label: '6h rate ÷ 24h rate, leaves Declining above', value: ratio, cutoff: m.declineHoldRate, slot: slot.x, room: ratio == null ? null : (ratio - m.declineHoldRate) / m.declineHoldRate },
      drop, zombie, trades,
    );
  }
  const readable = rules.filter((rule) => rule.room != null);
  // Past a cutoff: negative room, or zero room on a rule that fires at its cutoff (decay, reserve drop, Zombie count).
  const past = (rule: Rule | null | undefined) => !!rule && rule.room != null && (rule.room < 0 || (rule.room === 0 && firesAtCutoff.has(rule.key)));
  const dropRule = readable.find((rule) => rule.key === 'drop');
  // Declining by reserve: the reserve is still `reserveDrop` below its high, so the recovery rate alone does not end it.
  const reserveHolds = state === 'Declining' && past(dropRule);
  // For Declining the nearest is what ends it: the reserve while it is down, else the recovery rate (room may be negative).
  // Reviving: the thinner of its two entry conditions. The Zombie count is named on its own line when one signal is left.
  const nearest = state === 'Declining'
    ? (reserveHolds ? dropRule! : readable.find((rule) => rule.key === 'recover') ?? null)
    : [...readable].filter((rule) => state !== 'Reviving' || rule.key === 'rise' || rule.key === 'wallets').sort((a, b) => a.room! - b.room!)[0] ?? null;
  const text: string[] = [];
  if (!rules.length) {
    const line = say('COV_MARGIN_STATE', 'autopsy_margins', { state: slot.text(state) }, seed);
    if (line) text.push(line);
  } else if (!nearest) {
    const line = say('COV_MARGIN_NO_DATA', 'autopsy_margins', { state: slot.text(state) }, seed);
    if (line) text.push(line);
  } else {
    // A rule already past its cutoff is never written as room "away" from it: say why the state still holds.
    const code = state === 'Declining'
      ? reserveHolds ? 'MARGIN_RECOVER_RESERVE' : nearest.room! > 0 ? 'MARGIN_RECOVER_MET' : 'MARGIN_RECOVER'
      : state === 'Reviving' ? (past(nearest) ? 'COV_MARGIN_PAST' : 'MARGIN_REVIVING')
      : past(nearest) ? (nearest.key === 'decay' ? 'MARGIN_DECAY_UNCONFIRMED' : 'COV_MARGIN_PAST')
      : 'MARGIN_NEAREST';
    const line = say(code, 'autopsy_margins', {
      state: slot.text(state), rule: slot.text(nearest.label.replace(/,.*$/, '')), value: nearest.slot(nearest.value), cutoff: nearest.slot(nearest.cutoff),
      room: slot.pct(Math.abs(nearest.room!)), decline_age: slot.count(m.declineAgeHours), reserve_window: slot.count(m.reserveWindowHours),
    }, seed);
    if (line) text.push(line);
  }
  if (rules.includes(zombie) && score === m.zombieScore - 1) {
    const line = say('MARGIN_ZOMBIE_ONE', 'autopsy_margins', { score: slot.count(score), cutoff: slot.count(m.zombieScore) }, seed);
    if (line) text.push(line);
  }
  return {
    state,
    rows: rules.map((rule) => ({ key: rule.key, label: rule.label, value: shown(rule.slot(rule.value)), cutoff: shown(rule.slot(rule.cutoff)), room: rule.room, nearest: rule === nearest, past: past(rule) })),
    text,
  };
}
