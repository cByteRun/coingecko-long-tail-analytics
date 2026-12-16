/**
 * Move confirmation over the stored history: does a recorded move hold at the token's next observation?
 *
 *   PGLITE_DIR=<copy of data/pglite> node scripts/move-check.ts
 *
 * States as recorded, so a methodology change inside the history is not reapplied. See docs/VALIDATION_OBSERVATIONS.md#move-confirmation.
 */
import { sql } from 'drizzle-orm';
import { db } from '../server/db/client.ts';
import { tally } from '../server/lifecycle/confirm.ts';
import { moveChecks } from '../server/store.ts';

const database = await db();
const [range] = (await database.execute<{ min: string; max: string }>(sql`select min(as_of), max(as_of) from snapshots`)).rows;
const checks = await moveChecks(new Date(0), new Date(range.max));
const groups = new Map<string, typeof checks>();
for (const check of checks) {
  const key = `${check.from} → ${check.to}`;
  groups.set(key, [...(groups.get(key) ?? []), check]);
}
const all = tally(checks.map((c) => c.check));
const read = (t: ReturnType<typeof tally>) => t.held + t.reverted + t.onward;
console.log(`History ${range.min} → ${range.max}. ${checks.length} moves between classified states.\n`);
console.log('| Move | Moves | Held at next snapshot | Reverted | Moved on | Pending |\n| --- | ---: | --- | ---: | ---: | ---: |');
for (const [key, list] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
  const t = tally(list.map((c) => c.check));
  console.log(`| ${key} | ${list.length} | ${t.held} of ${read(t)} | ${t.reverted} | ${t.onward} | ${t.pending} |`);
}
console.log(`| All | ${checks.length} | ${all.held} of ${read(all)} | ${all.reverted} | ${all.onward} | ${all.pending} |`);
process.exit(0);
