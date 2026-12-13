import { methodology as m } from '../../shared/methodology.ts';
import type { GoldenHistory, GoldenKey, Metrics, State, TokenRow } from '../../shared/types.ts';
import { goldenChecks } from '../copy/watch.ts';
import { say, slot } from '../copy/render.ts';
import { templates } from '../copy/templates.ts';

/**
 * Golden over time, docs/METHODOLOGY.md#golden-over-time. The four Golden checks are re-applied to every stored
 * observation of the token, so a reader sees whether a check passes now, since when, and in how many snapshots.
 * A check without its input is `missing`, never failed. The current rules are applied to old observations.
 */
const keys: GoldenKey[] = ['signals', 'exit', 'wallets', 'buyers'];

const inputMissing = (key: GoldenKey, x: Metrics) => key === 'exit' ? x.reserveUsd == null
  : key === 'wallets' ? x.wallets.h24 == null : key === 'buyers' ? x.buyers24h == null || x.sellers24h == null : false;

export function goldenHistory(history: { asOf: Date; state: State; score: number; metrics: Metrics }[], seed: string): GoldenHistory {
  const marks = history.map((row) => {
    const checks = goldenChecks({ score: row.score, metrics: row.metrics } as TokenRow);
    const per = Object.fromEntries(keys.map((key) => [key, inputMissing(key, row.metrics) ? 'missing' : checks[key] ? 'pass' : 'fail'])) as Record<GoldenKey, 'pass' | 'fail' | 'missing'>;
    const all = keys.some((key) => per[key] === 'missing') ? 'missing' : keys.every((key) => per[key] === 'pass') ? 'pass' : 'fail';
    return { t: row.asOf.getTime(), per, all: all as 'pass' | 'fail' | 'missing' };
  });
  const last = history.at(-1)?.asOf.getTime() ?? null;

  /** Current run of one series: the status now, since when, how many snapshots, and k of n readable ones. */
  const run = (series: ('pass' | 'fail' | 'missing')[]) => {
    const now = series.at(-1) ?? 'missing';
    let start = series.length - 1;
    while (start > 0 && series[start - 1] === now) start--;
    const readable = series.filter((mark) => mark !== 'missing');
    const changedAt = start > 0 && series[start - 1] !== 'missing' ? new Date(marks[start].t).toISOString() : null;
    return {
      now, since: series.length ? new Date(marks[start].t).toISOString() : null, snapshots: series.length - start,
      hours: series.length && last != null ? Math.round((last - marks[start].t) / 360000) / 10 : null,
      passed: readable.filter((mark) => mark === 'pass').length, of: readable.length, changedAt,
    };
  };
  const checks = keys.map((key) => ({ key, ...run(marks.map((mark) => mark.per[key])) }));
  const golden = run(marks.map((mark) => mark.all));

  const text: string[] = [];
  const recent = marks.slice(-m.watch.historyPoints);
  if (!marks.length) {
    const line = say('COV_GOLD_NO_HISTORY', 'autopsy_golden', {}, seed);
    if (line) text.push(line);
  } else {
    const code = golden.now === 'pass' ? (golden.changedAt ? 'GOLD_RUN' : 'GOLD_ALWAYS') : golden.passed ? 'GOLD_LOST' : 'GOLD_NEVER';
    const line = say(code, 'autopsy_golden', {
      since: slot.time(golden.since), snapshots: slot.count(golden.snapshots), hours: slot.num(golden.hours),
      passed: slot.count(golden.passed), of: slot.count(golden.of), changed_at: slot.time(golden.changedAt),
    }, seed);
    if (line) text.push(line);
    // The check that changed most recently, the likeliest reason the grade moved.
    const moved = checks.filter((check) => check.changedAt).sort((a, b) => Date.parse(b.changedAt!) - Date.parse(a.changedAt!))[0];
    if (moved) {
      // The condition name as written in its template: say() capitalizes a sentence start, which is wrong mid-sentence.
      const name = templates.find((t) => t.code === `WATCH_CHECK_${moved.key.toUpperCase()}` && t.context === 'watch_condition')?.variants[0].text ?? null;
      const change = say(moved.now === 'pass' ? 'GOLD_CHECK_GAINED' : 'GOLD_CHECK_LOST', 'autopsy_golden', {
        check: slot.text(name), at: slot.time(moved.changedAt), snapshots: slot.count(moved.snapshots),
      }, seed);
      if (change) text.push(change);
    }
  }
  return {
    points: recent.map((mark) => ({ t: mark.t, ...mark.per, all: mark.all })),
    checks, golden, text,
  };
}
