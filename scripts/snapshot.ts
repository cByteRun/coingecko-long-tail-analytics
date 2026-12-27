/**
 * Take one snapshot into the store. `--if-older <minutes>` skips when the newest one is more recent.
 * In GitHub Actions it reports `collected` and `snapshot_id` as step outputs.
 */
import { appendFileSync } from 'node:fs';
import { takeSnapshot } from '../server/snapshot.ts';
import { latestSnapshot } from '../server/store.ts';

const flag = process.argv.indexOf('--if-older');
const minutes = flag > 0 ? Number(process.argv[flag + 1]) : 0;
const latest = await latestSnapshot();
const recent = latest && Date.now() - latest.asOf.getTime() < minutes * 60000;
const result = recent ? { skipped: true, id: latest.id, asOf: latest.asOf.toISOString() } : await takeSnapshot();
console.log(JSON.stringify(result, null, 2));
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `collected=${!recent}\nsnapshot_id=${result.id}\n`);
process.exit(0);
