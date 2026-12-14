/**
 * State persistence: does a state still hold N hours later?
 *
 *   PGLITE_DIR=<copy of data/pglite> node scripts/persistence.ts [--hours 168] [--fill]
 *
 * Every token's stored history is reclassified under the current methodology, so both ends of a pair
 * use the same rules. The base is the latest snapshot that has a later snapshot at least `hours` after it.
 * A token missing from that later snapshot left the observed set: it is counted apart, never as a change.
 * --fill writes d7_state and d7_as_of into due rows of validation/labels.csv and a `d7` field into due frozen cases.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { methodology } from '../shared/methodology.ts';
import type { Metrics, State } from '../shared/types.ts';
import { db } from '../server/db/client.ts';
import { classify } from '../server/lifecycle/classify.ts';
import { caseDir, readCases } from './cases.ts';

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const hours = Number(arg('hours') ?? 24 * 7);
const fill = process.argv.includes('--fill');
const states: State[] = ['Golden', 'Alive', 'Declining', 'Zombie', 'Dormant', 'Reviving', 'Unknown'];
const hour = 3600000;

const database = await db();
const snapshots = (await database.execute<{ id: number; as_of: string; source: string }>(sql`select id, as_of, source from snapshots order by as_of`)).rows
  .map((s) => ({ id: s.id, asOf: new Date(s.as_of).getTime(), source: s.source }));
const rows = (await database.execute<{ mint: string; snapshot_id: number; as_of: string; state: State; metrics: Metrics; pool_created_at: string | null }>(sql`
  select s.mint, s.snapshot_id, s.as_of, s.state, s.metrics, t.pool_created_at
  from token_states s join tokens t using (mint) order by s.mint, s.as_of`)).rows;

// Reclassify each token's history in order, so the previous state also follows the current rules.
const history = new Map<string, Map<number, State>>();
let last: { mint: string; state: State; reserveUsd: number | null; metrics: Metrics } | null = null;
let reserves: { at: number; usd: number }[] = [];
for (const row of rows) {
  const at = new Date(row.as_of).getTime();
  if ((last as { mint: string } | null)?.mint !== row.mint) reserves = [];
  reserves = reserves.filter((r) => at - r.at <= methodology.reserveWindowHours * 3600000);
  const reserveHigh = reserves.length ? Math.max(...reserves.map((r) => r.usd)) : null;
  const previous = last?.mint === row.mint ? { state: last.state, reserveUsd: last.reserveUsd, reserveHigh, metrics: last.metrics } : null;
  const created = row.pool_created_at ? new Date(row.pool_created_at).toISOString() : null;
  const { state } = classify(row.metrics, previous, created, new Date(row.as_of).getTime());
  if (!history.has(row.mint)) history.set(row.mint, new Map());
  history.get(row.mint)!.set(row.snapshot_id, state);
  last = { mint: row.mint, state, reserveUsd: row.metrics.reserveUsd, metrics: row.metrics };
  if (row.metrics.reserveUsd != null) reserves.push({ at, usd: row.metrics.reserveUsd });
}

const iso = (time: number) => new Date(time).toISOString().replace(/:\d\d\.\d+Z$/, ' UTC').replace('T', ' ');
const span = snapshots.length > 1 ? (snapshots.at(-1)!.asOf - snapshots[0].asOf) / hour : 0;
const pairOf = (asOf: number) => snapshots.find((s) => s.asOf >= asOf + hours * hour);
const base = [...snapshots].reverse().find((s) => pairOf(s.asOf));

console.log(`Methodology ${methodology.version}. History ${snapshots.length} snapshots over ${span.toFixed(1)}h. Horizon ${hours}h.`);
const latest = snapshots.at(-1);
if (latest) {
  const counts = new Map<State, number>();
  for (const [, byId] of history) { const state = byId.get(latest.id); if (state) counts.set(state, (counts.get(state) ?? 0) + 1); }
  console.log(`Latest snapshot ${iso(latest.asOf)}: ${states.map((state) => `${state} ${counts.get(state) ?? 0}`).join(', ')}.`);
}
if (!base) {
  console.log(`No snapshot pair ${hours}h apart yet. Longest available horizon: ${Math.floor(span * 10) / 10}h.`);
} else {
  const later = pairOf(base.asOf)!;
  const table = new Map<State, { n: number; same: number; gone: number; moves: Map<State, number> }>();
  for (const [, byId] of history) {
    const from = byId.get(base.id);
    if (!from) continue;
    const entry = table.get(from) ?? { n: 0, same: 0, gone: 0, moves: new Map() };
    table.set(from, entry);
    entry.n++;
    const to = byId.get(later.id);
    if (!to) entry.gone++;
    else if (to === from) entry.same++;
    else entry.moves.set(to, (entry.moves.get(to) ?? 0) + 1);
  }
  const total = [...table.values()].reduce((sum, e) => ({ n: sum.n + e.n, same: sum.same + e.same, gone: sum.gone + e.gone }), { n: 0, same: 0, gone: 0 });
  console.log(`Base ${iso(base.asOf)} (${base.source}) → ${iso(later.asOf)} (${later.source}), ${((later.asOf - base.asOf) / hour).toFixed(1)}h apart.\n`);
  console.log('| State at base | Tokens | Unchanged | Moved to | Not observed later |\n| --- | ---: | --- | --- | ---: |');
  for (const state of states) {
    const e = table.get(state);
    if (!e) continue;
    const seen = e.n - e.gone;
    const moves = [...e.moves].sort((a, b) => b[1] - a[1]).map(([to, k]) => `${to} ${k}`).join(', ') || '—';
    console.log(`| ${state} | ${e.n} | ${e.same} of ${seen} | ${moves} | ${e.gone} |`);
  }
  console.log(`| All | ${total.n} | ${total.same} of ${total.n - total.gone} | | ${total.gone} |`);
}

// Seven-day reads for hand labels and frozen cases.
const week = 7 * 24 * hour;
const stateAt = (mint: string, asOf: number) => {
  const target = snapshots.find((s) => s.asOf >= asOf + week && history.get(mint)?.has(s.id));
  return target ? { asOf: new Date(target.asOf).toISOString(), state: history.get(mint)!.get(target.id)! } : null;
};
const csv = readFileSync('validation/labels.csv', 'utf8').trimEnd().split('\n');
const header = csv[0].split(',');
const col = (name: string) => header.indexOf(name);
let labelsDue = 0;
const labelRows = csv.slice(1).map((line) => {
  const cells = line.split(',');
  if (cells[col('d7_state')]) return line;
  const read = stateAt(cells[col('mint')], Date.parse(cells[col('as_of')]));
  if (!read) return line;
  labelsDue++;
  cells[col('d7_state')] = read.state;
  cells[col('d7_as_of')] = read.asOf;
  return cells.join(',');
});
const cases = readCases();
let casesDue = 0;
for (const c of cases) {
  const read = (c as { d7?: unknown }).d7 ? null : stateAt(c.token.mint, Date.parse(c.snapshot.asOf));
  if (!read) continue;
  casesDue++;
  if (fill) writeFileSync(`${caseDir}/${c.id}-${c.token.symbol.replace(/[^\w-]/g, '').toLowerCase() || c.token.mint.slice(0, 6)}.json`,
    JSON.stringify({ ...c, d7: { ...read, methodology: methodology.version } }, null, 2) + '\n');
}
if (fill && labelsDue) writeFileSync('validation/labels.csv', [csv[0], ...labelRows].join('\n') + '\n');
console.log(`\nSeven-day reads due: ${labelsDue} of ${csv.length - 1} labels, ${casesDue} of ${cases.length} frozen cases${fill ? ', written' : ''}.`);
process.exit(0);
