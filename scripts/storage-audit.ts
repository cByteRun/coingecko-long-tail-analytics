/**
 * What the snapshot store holds, and whether every file matches its manifest. Reads only.
 *
 *   pnpm storage:audit
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { manifestFiles } from '../server/storage/format.ts';
import { readManifest, storePath, timeline } from '../server/storage/store.ts';

const manifest = await readManifest();
const latest = manifest.snapshots.at(-1);
if (!latest) throw new Error('The snapshot store is empty. Take a snapshot, or pull the published store.');
const broken: string[] = [];
for (const ref of manifestFiles(manifest)) {
  const body = await readFile(storePath(ref)).catch(() => null);
  if (!body || createHash('sha256').update(body).digest('hex') !== ref.sha256) broken.push(ref.file);
}
const mb = (refs: { bytes: number }[]) => Math.round(refs.reduce((sum, ref) => sum + ref.bytes, 0) / 1e4) / 100;
const { files } = manifest;
const at = Date.parse(latest.asOf);
/** The stored snapshot nearest `hours` before the newest one: what a comparison over that window reads. */
const pair = (hours: number) => {
  const near = manifest.snapshots.slice(0, -1).map(({ id, asOf }) => ({ id, asOf, hours: Math.round((at - Date.parse(asOf)) / 36e4) / 10 }))
    .sort((a, b) => Math.abs(a.hours - hours) - Math.abs(b.hours - hours))[0];
  return near ?? null;
};
const line = await timeline();
console.log(JSON.stringify({
  format: manifest.format, version: manifest.version, latest: { id: latest.id, asOf: latest.asOf, tokens: latest.tokens },
  nearest: { '6h': pair(6), '24h': pair(24), '7d': pair(168) },
  snapshots: { full: manifest.snapshots.length, timeline: line.snapshots.length, taken: manifest.taken }, tokens: line.tokens.size, moves: line.moves().length,
  megabytes: {
    snapshots: mb(manifest.snapshots), history: mb(Object.values(manifest.history)), moves: mb(Object.values(manifest.moves)), evidence: mb(Object.values(manifest.evidence)),
    tokens: mb(files.tokens ? [files.tokens] : []), info: mb(files.info ? [files.info] : []), timeline: mb(files.timeline ? [files.timeline] : []),
    reports: mb(files.reports ? [files.reports] : []), total: mb(manifestFiles(manifest)),
  },
  broken,
}, null, 2));
if (broken.length) process.exitCode = 1;
