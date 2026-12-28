/**
 * Download the published snapshot store into STORE_DIR (default data/store).
 *
 *   pnpm store:pull [--force]
 *
 * The store is one file in the `store` release (scripts/store-release.ts). Vercel runs this before each build and ships
 * the files with the function. Every file is checked against the manifest. A local store with newer snapshots is kept
 * unless `--force`.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { lockStore, manifestPath, storeDir } from '../server/storage/files.ts';
import { manifestFiles, type Manifest } from '../server/storage/format.ts';
import { baseFile, bundle, download, repositoryOf, storeRemote, unbundle, type Latest } from './store-release.ts';

const target = storeDir();
mkdirSync(dirname(target), { recursive: true });
const release = lockStore();
const work = mkdtempSync(join(dirname(target), 'store-pull-'));

/** Until the first run of the release job the store is one commit on the `snapshots` branch. */
function fromBranch(): Buffer {
  const clone = join(work, 'branch');
  execFileSync('git', ['clone', '--quiet', '--depth', '1', '--single-branch', '--branch', 'snapshots', storeRemote(), clone], { stdio: ['ignore', 'inherit', 'inherit'] });
  return bundle(readFileSync(join(clone, 'manifest.json')), (file) => readFileSync(join(clone, file)));
}

try {
  const repository = repositoryOf(storeRemote());
  const pointer = await download(repository, 'latest.json');
  const latest = pointer && JSON.parse(pointer.toString('utf8')) as Latest;
  const body = latest ? await download(repository, latest.file) : fromBranch();
  if (!body) throw new Error(`The release names ${latest?.file}, which is not there.`);
  const { manifest, files } = unbundle(body);
  if (latest && manifest.version !== latest.version) throw new Error(`${latest.file} holds version ${manifest.version}.`);
  const local = existsSync(manifestPath()) ? JSON.parse(readFileSync(manifestPath(), 'utf8')) as Manifest : null;
  const newest = (value: Manifest | null) => value?.snapshots.at(-1)?.asOf ?? '';
  if (newest(local) > newest(manifest) && !process.argv.includes('--force')) {
    throw new Error(`The local store is newer (${newest(local)}) than the published one (${newest(manifest)}). Use --force to replace it.`);
  }
  const next = join(work, 'store');
  for (const [file, content] of files) {
    mkdirSync(dirname(join(next, file)), { recursive: true });
    writeFileSync(join(next, file), content);
  }
  if (existsSync(target)) {
    // The replaced store stays beside the new one until the next pull.
    rmSync(`${target}.previous`, { recursive: true, force: true });
    renameSync(target, `${target}.previous`);
  }
  renameSync(next, target);
  writeFileSync(baseFile(), latest ? String(latest.version) : 'branch');
  console.log(`Snapshot store of ${newest(manifest)} from the ${latest ? 'release' : 'branch'}: ${manifest.snapshots.length} snapshots, ${manifestFiles(manifest).length} files.`);
} finally {
  rmSync(work, { recursive: true, force: true });
  release();
}
