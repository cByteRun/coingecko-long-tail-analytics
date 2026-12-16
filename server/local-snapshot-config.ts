import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

// The local schedule is configured in .env. Keep other environment overrides, including database paths.
// Load this before app.ts so Autopsy and the scheduler use the same interval.
try {
  const local = parseEnv(readFileSync('.env', 'utf8')).SNAPSHOT_INTERVAL_MINUTES;
  if (local !== undefined) process.env.SNAPSHOT_INTERVAL_MINUTES = local;
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

const raw = process.env.SNAPSHOT_INTERVAL_MINUTES?.trim();
const minutes = Number(raw ?? 15);
const valid = !!raw && Number.isFinite(minutes) && minutes >= 0 && Number.isFinite(minutes * 60000);
if (raw !== undefined && !valid) console.warn('Invalid SNAPSHOT_INTERVAL_MINUTES. Using 15 minutes.');
const intervalMinutes = valid ? minutes : 15;
process.env.SNAPSHOT_INTERVAL_MINUTES = String(intervalMinutes);
export const snapshotInterval = intervalMinutes * 60000;
