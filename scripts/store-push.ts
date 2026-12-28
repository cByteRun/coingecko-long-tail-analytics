/**
 * Publish the local snapshot store to the `store` release (scripts/store-release.ts).
 *
 *   pnpm store:push
 *
 * Needs the `gh` CLI. The push is refused when the release moved since `pnpm store:pull`: pull again instead of
 * overwriting another collection.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lockStore, manifestPath, storeDir } from '../server/storage/files.ts';
import type { Manifest } from '../server/storage/format.ts';
import { baseFile, bundle, copies, download, fileOf, repositoryOf, storeRemote, tag, unbundle, type Latest } from './store-release.ts';

const release = lockStore();
const work = mkdtempSync(join(tmpdir(), 'store-push-'));
try {
  const repository = repositoryOf(storeRemote());
  const gh = (...args: string[]) => execFileSync('gh', [...args, '--repo', repository], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
  const text = readFileSync(manifestPath());
  const { version, snapshots } = JSON.parse(text.toString('utf8')) as Manifest;
  const snapshot = snapshots.at(-1);
  if (!snapshot) throw new Error('The snapshot store is empty.');
  const pointer = await download(repository, 'latest.json');
  const published = pointer && JSON.parse(pointer.toString('utf8')) as Latest;
  const base = existsSync(baseFile()) ? readFileSync(baseFile(), 'utf8').trim() : '';
  if (published && (base !== String(published.version) || version <= published.version)) {
    throw new Error(`The release holds version ${published.version}, this store is version ${version} from ${base || 'no pull'}. Pull first.`);
  }
  const body = bundle(text, (file) => readFileSync(join(storeDir(), file)));
  unbundle(body); // Checked before it is published.
  const file = join(work, fileOf(version));
  writeFileSync(file, body);
  const latest: Latest = { file: fileOf(version), version, asOf: snapshot.asOf, bytes: body.length, sha256: createHash('sha256').update(body).digest('hex') };
  writeFileSync(join(work, 'latest.json'), `${JSON.stringify(latest, null, 2)}\n`);
  // --clobber replaces what an interrupted upload of this version left.
  gh('release', 'upload', tag, file, '--clobber');
  gh('release', 'upload', tag, join(work, 'latest.json'), '--clobber');
  writeFileSync(baseFile(), String(version));
  const versions = (JSON.parse(gh('release', 'view', tag, '--json', 'assets')).assets as { name: string }[])
    .flatMap(({ name }) => /^store-(\d+)\.bin$/.exec(name)?.[1] ?? []).map(Number).sort((a, b) => b - a);
  for (const old of versions.slice(copies)) gh('release', 'delete-asset', tag, fileOf(old), '--yes');
  console.log(`Published snapshot ${snapshot.id} of ${snapshot.asOf} as version ${version}.`);
} finally {
  rmSync(work, { recursive: true, force: true });
  release();
}
