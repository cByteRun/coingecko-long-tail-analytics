/**
 * Liquidity Flow track record over the stored snapshots, read through the running API, so it never opens the database:
 *
 *   pnpm validate:flows [--outcome 12] [--step 6] [--api http://127.0.0.1:8787]
 *
 * For each anchor snapshot (every `--step` hours, oldest first) the flow is the reserve against the snapshot nearest
 * `liquidityFlow.hours` earlier, and the outcome is the state in the snapshot nearest `--outcome` hours later. The same
 * functions as the screens (server/lifecycle/liquidity.ts). A token is counted at each anchor it was read at, so the
 * rows are token-readings, not tokens. See docs/VALIDATION_OBSERVATIONS.md#liquidity-flow-track-record.
 */
import { parseArgs } from 'node:util';
import { methodology as m } from '../shared/methodology.ts';
import type { FlowTrack, ScreenerPage, TokenRow } from '../shared/types.ts';
import { flowsOf, flowTrack, flowWindowOk } from '../server/lifecycle/liquidity.ts';

const { values } = parseArgs({ options: { outcome: { type: 'string', default: String(m.liquidityFlow.outcomeHours) }, step: { type: 'string', default: String(m.liquidityFlow.hours) }, api: { type: 'string', default: `http://127.0.0.1:${process.env.API_PORT ?? 8787}` } } });
const hour = 3600000;
const outcomeHours = Number(values.outcome);
const stepHours = Number(values.step);
const get = async <T>(path: string) => {
  const response = await fetch(`${values.api}${path}`);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return await response.json() as T;
};

const { snapshots } = await get<{ snapshots: { id: number; asOf: string }[] }>('/api/pulse');
const list = snapshots.map((s) => ({ id: s.id, asOf: new Date(s.asOf) })).sort((a, b) => a.asOf.getTime() - b.asOf.getTime());
const nearest = (target: number) => list.reduce((best, s) => (Math.abs(s.asOf.getTime() - target) < Math.abs(best.asOf.getTime() - target) ? s : best));
const rows = new Map<number, TokenRow[]>();
const rowsOf = async (id: number) => {
  if (!rows.has(id)) rows.set(id, (await get<ScreenerPage>(`/api/tokens?snapshot=${id}`)).tokens as TokenRow[]);
  return rows.get(id)!;
};

const total = new Map<string, { n: number; active: number; faded: number; unread: number }>();
const add = (key: string, entry: { n: number; active: number; faded: number; unread: number }) => {
  const sum = total.get(key) ?? { n: 0, active: 0, faded: 0, unread: 0 };
  for (const field of ['n', 'active', 'faded', 'unread'] as const) sum[field] += entry[field];
  total.set(key, sum);
};
const anchors: string[] = [];
const latest = list.at(-1)!.asOf.getTime();
for (let at = list[0].asOf.getTime() + m.liquidityFlow.hours * hour; at <= latest - outcomeHours * hour + m.liquidityFlow.toleranceHours * hour; at += stepHours * hour) {
  const anchor = nearest(at);
  const before = nearest(anchor.asOf.getTime() - m.liquidityFlow.hours * hour);
  const outcome = nearest(anchor.asOf.getTime() + outcomeHours * hour);
  if (!flowWindowOk(anchor.asOf, before.asOf) || Math.abs((outcome.asOf.getTime() - anchor.asOf.getTime()) / hour - outcomeHours) > m.liquidityFlow.toleranceHours) continue;
  const [thenRows, beforeRows, outcomeRows] = await Promise.all([rowsOf(anchor.id), rowsOf(before.id), rowsOf(outcome.id)]);
  const track: FlowTrack = flowTrack({ asOf: anchor.asOf, rows: thenRows, flows: flowsOf(thenRows, { asOf: before.asOf, rows: beforeRows }, anchor.asOf) }, { asOf: outcome.asOf, rows: outcomeRows });
  anchors.push(`${anchor.asOf.toISOString().slice(0, 16)} → ${outcome.asOf.toISOString().slice(0, 16)}`);
  for (const marker of track.markers) add(marker.label, marker);
}

console.log(`Liquidity Flow track record, ${m.version}: flow over ${m.liquidityFlow.hours}h, outcome ${outcomeHours}h later, anchors every ${stepHours}h.`);
console.log(`Snapshots ${list[0].asOf.toISOString().slice(0, 16)} → ${list.at(-1)!.asOf.toISOString().slice(0, 16)} UTC. Anchors: ${anchors.length ? anchors.join('; ') : 'none'}.\n`);
console.log('| Marker at the anchor | Token-readings | Faded later | Active later | Unread |\n| --- | ---: | --- | ---: | ---: |');
for (const [label, entry] of total) {
  const read = entry.active + entry.faded;
  console.log(`| ${label} | ${entry.n} | ${entry.faded} of ${read} | ${entry.active} | ${entry.unread} |`);
}
