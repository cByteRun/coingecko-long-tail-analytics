import { mkdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
const folder = new URL('../data/', import.meta.url);
let database;
function db() {
  if (!database) {
    const location = process.env.ALPHA_DB_PATH;
    if (!location) mkdirSync(folder, { recursive: true });
    database = new DatabaseSync(location || fileURLToPath(new URL('alpha-desk.sqlite', folder)));
    database.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS snapshots (time TEXT PRIMARY KEY, payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, payload TEXT NOT NULL);
    `);
  }
  return database;
}
export function legacySnapshot() {
  if (process.env.ALPHA_DB_PATH) return null;
  try { return JSON.parse(readFileSync(new URL('solana-pools.json', folder), 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; return null; }
}
export function saveSnapshot(snapshot) {
  db().prepare('INSERT OR IGNORE INTO snapshots VALUES (?, ?)').run(snapshot.asOf, JSON.stringify(snapshot));
  return snapshot;
}
export function snapshots(since) {
  return db().prepare('SELECT payload FROM snapshots WHERE time >= ? ORDER BY time DESC')
    .all(new Date(since).toISOString()).map(({ payload }) => JSON.parse(payload));
}
export function launchHistory(since) {
  return db().prepare(`
    SELECT time AS asOf, json_extract(payload, '$.launches') AS launches,
      json_extract(payload, '$.launchChecks') AS launchChecks
    FROM snapshots WHERE time >= ? ORDER BY time
  `).all(new Date(since).toISOString()).map(({ asOf, launches, launchChecks }) => ({
    asOf, launches: JSON.parse(launches ?? '[]'), launchChecks: JSON.parse(launchChecks ?? '[]'),
  }));
}
export function latestSnapshot() {
  const row = db().prepare('SELECT payload FROM snapshots ORDER BY time DESC LIMIT 1').get();
  return row ? JSON.parse(row.payload) : legacySnapshot();
}
export function snapshotAt(asOf) {
  const row = db().prepare('SELECT payload FROM snapshots WHERE time = ?').get(asOf);
  if (row) return JSON.parse(row.payload);
  const legacy = legacySnapshot();
  return legacy?.asOf === asOf ? legacy : null;
}
export function saveReport(report) {
  db().prepare('INSERT INTO reports VALUES (?, ?)').run(report.id, JSON.stringify(report));
  return report;
}
export function readReport(id) {
  const row = db().prepare('SELECT payload FROM reports WHERE id = ?').get(id);
  return row ? JSON.parse(row.payload) : null;
}
