import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { methodology } from '../shared/methodology.ts';

// The local schedule is configured in .env. Keep other environment overrides, including the store path.
// Load this before app.ts so Autopsy and the scheduler use the same interval.
try {
  const local = parseEnv(readFileSync('.env', 'utf8')).SNAPSHOT_INTERVAL_MINUTES;
  if (local !== undefined) process.env.SNAPSHOT_INTERVAL_MINUTES = local;
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

const raw = process.env.SNAPSHOT_INTERVAL_MINUTES?.trim();
const { everyMinutes } = methodology.collection;
const minutes = Number(raw ?? everyMinutes);
const valid = !!raw && Number.isFinite(minutes) && minutes >= 0 && Number.isFinite(minutes * 60000);
if (raw !== undefined && !valid) console.warn(`Invalid SNAPSHOT_INTERVAL_MINUTES. Using ${everyMinutes} minutes.`);
const intervalMinutes = valid ? minutes : everyMinutes;
process.env.SNAPSHOT_INTERVAL_MINUTES = String(intervalMinutes);
export const snapshotInterval = intervalMinutes * 60000;
