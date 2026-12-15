import { methodology as m } from '../../shared/methodology.ts';
import { depthBand, outcomeOf } from '../../shared/regime.ts';
import type { FourReads, OutcomeTable, RegimeSummary, RegimeVerdict, State } from '../../shared/types.ts';
import { say, slot } from '../copy/render.ts';

/**
 * Four reads across many tokens, docs/METHODOLOGY.md#four-reads: tokens or holdings grouped by the verdict of their four
 * reads, weighted by value in a wallet and by count elsewhere, and the depth comparison of what came next.
 */
const order: RegimeVerdict[] = ['steady', 'watch', 'risk', 'unread'];

export function regimeSummary(items: { mint: string; weight: number; reads: FourReads }[], kind: 'wallet' | 'scope', seed: string): RegimeSummary {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  const groups = order.map((verdict) => {
    const list = items.filter((item) => item.reads.verdict === verdict);
    return { verdict, count: list.length, share: total > 0 ? list.reduce((sum, item) => sum + item.weight, 0) / total : 0, mints: list.map((item) => item.mint) };
  });
  const by = Object.fromEntries(groups.map((group) => [group.verdict, group])) as Record<RegimeVerdict, (typeof groups)[number]>;
  const read = items.length - by.unread.count;
  const key = `${seed}|regime`;
  const text = !read ? [say('COV_REG_NONE', 'regime', {}, key)] : [
    kind === 'wallet'
      ? say('REG_WALLET', 'regime', {
        steady: slot.count(by.steady.count), steady_share: slot.pct(by.steady.share), risk: slot.count(by.risk.count), risk_share: slot.pct(by.risk.share),
        watch: slot.count(by.watch.count),
      }, key)
      : say('REG_SCOPE', 'regime', { n: slot.count(read), steady: slot.count(by.steady.count), watch: slot.count(by.watch.count), risk: slot.count(by.risk.count) }, key),
  ];
  if (kind === 'wallet' && read && by.unread.count) {
    text.push(say('COV_REG_UNREAD', 'regime', { unread: slot.count(by.unread.count), unread_share: slot.pct(by.unread.share), min_reads: slot.count(m.regime.minReads) }, key));
  }
  return { groups, text: text.filter((line): line is string => !!line) };
}

/**
 * Depth comparison: for the active state with the most counted tokens, how often tokens with a deep pool (the reference
 * position at Exit High) and a thin pool (Exit Low) read Dormant or Unknown a day after their first reading in it.
 */
export function depthLine(table: OutcomeTable | null, seed: string): string[] {
  if (!table) return [];
  const candidates: State[] = ['Alive', 'Golden', 'Declining', 'Zombie', 'Reviving'];
  const state = candidates.map((item) => ({ item, n: outcomeOf(table, item).n })).sort((a, b) => b.n - a.n)[0]?.item;
  if (!state) return [];
  const high = outcomeOf(table, state, 'High');
  const low = outcomeOf(table, state, 'Low');
  if (high.n < m.confirmMin || low.n < m.confirmMin) return [];
  const line = say('REG_DEPTH', 'regime', {
    state: slot.text(state), probe_usd: slot.usd(m.positionProbeUsd), high_k: slot.count(high.faded), high_n: slot.count(high.n),
    low_k: slot.count(low.faded), low_n: slot.count(low.n), hours: slot.count(table.hours),
  }, `${seed}|depth`);
  return line ? [line] : [];
}

export { depthBand };
