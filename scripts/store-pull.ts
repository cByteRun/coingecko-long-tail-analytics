/**
 * Download the published snapshot store into STORE_DIR (default data/store).
 *
 *   pnpm store:pull [--force]
 *
 * The store is one commit on the `snapshots` branch. Vercel runs this before each build and ships the files with the
 * function. Every file is checked against the manifest. A local store with newer snapshots is kept unless `--force`.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { lockStore, manifestPath, storeDir } from '../server/storage/files.ts';
import { manifestFiles, readableFormats, type Manifest } from '../server/storage/format.ts';
import { baseFile, branch, storeRemote } from './store-remote.ts';

const target = storeDir();
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as Manifest;
mkdirSync(dirname(target), { recursive: true });
const release = lockStore();
const work = mkdtempSync(join(dirname(target), 'store-pull-'));
try {
  execFileSync('git', ['clone', '--quiet', '--depth', '1', '--single-branch', '--branch', branch, storeRemote(), work], { stdio: ['ignore', 'inherit', 'inherit'] });
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: work, encoding: 'utf8' }).trim();
  const manifest = read(join(work, 'manifest.json'));
  if (!readableFormats.includes(manifest.format)) throw new Error(`The published store has format ${manifest.format}; this version reads ${readableFormats.join(' and ')}.`);
  for (const ref of manifestFiles(manifest)) {
    const hash = createHash('sha256').update(readFileSync(join(work, ref.file))).digest('hex');
    if (hash !== ref.sha256) throw new Error(`${ref.file} does not match its checksum.`);
  }
  const local = existsSync(manifestPath()) ? read(manifestPath()) : null;
  const newest = (value: Manifest | null) => value?.snapshots.at(-1)?.asOf ?? '';
  if (newest(local) > newest(manifest) && !process.argv.includes('--force')) {
    throw new Error(`The local store is newer (${newest(local)}) than the published one (${newest(manifest)}). Use --force to replace it.`);
  }
  rmSync(join(work, '.git'), { recursive: true, force: true });
  if (existsSync(target)) {
    // The replaced store stays beside the new one until the next pull.
    rmSync(`${target}.previous`, { recursive: true, force: true });
    renameSync(target, `${target}.previous`);
  }
  renameSync(work, target);
  writeFileSync(baseFile(), commit);
  console.log(`Snapshot store of ${newest(manifest)}: ${manifest.snapshots.length} snapshots, ${manifestFiles(manifest).length} files.`);
} finally {
  rmSync(work, { recursive: true, force: true });
  release();
}
