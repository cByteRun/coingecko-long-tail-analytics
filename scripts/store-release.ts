import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { manifestFiles, readableFormats, type Manifest } from '../server/storage/format.ts';
import { storeDir } from '../server/storage/files.ts';

/**
 * The published store is one file in the `store` release of the repository, docs/ARCHITECTURE.md#hosted-store. A release
 * file can be deleted for good, while every push to a branch leaves its old files in the repository.
 * `latest.json` names the newest file. It is replaced after the upload, so a failed upload loses nothing.
 */
export const tag = 'store';
/** Files kept in the release: the newest one and those before it, to go back to. */
export const copies = 3;
export interface Latest { file: string; version: number; asOf: string; bytes: number; sha256: string }
export const fileOf = (version: number) => `store-${version}.bin`;
/** The release version the local store was pulled from. A push replaces that version only. */
export const baseFile = () => `${storeDir()}.base`;

/** Repository of the store: SNAPSHOT_REPO, the repository Vercel builds, or this checkout's origin. */
export function storeRemote(): string {
  const { SNAPSHOT_REPO, VERCEL_GIT_REPO_OWNER: owner, VERCEL_GIT_REPO_SLUG: slug } = process.env;
  if (SNAPSHOT_REPO?.trim()) return SNAPSHOT_REPO.trim();
  if (owner && slug) return `https://github.com/${owner}/${slug}.git`;
  return execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
}
/** `owner/name` of a GitHub remote. */
export function repositoryOf(remote: string): string {
  const name = /github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(remote)?.[1];
  if (!name) throw new Error('The snapshot store needs a GitHub repository.');
  return name;
}

/** Read a file of the public release. No API call, so the shared address of a build machine meets no API limit. Null when it is not there. */
export async function download(repository: string, file: string): Promise<Buffer | null> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`https://github.com/${repository}/releases/download/${tag}/${file}`, { cache: 'no-store', signal: AbortSignal.timeout(120000) }).catch((error: Error) => error);
    if (response instanceof Response && response.ok) return Buffer.from(await response.arrayBuffer());
    // `latest.json` is absent for a moment while it is replaced, so a 404 is asked about again too.
    if (attempt === 4) {
      if (response instanceof Response && response.status === 404) return null;
      throw new Error(`Cannot download ${file}: ${response instanceof Response ? response.status : response.message}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}

/** One file: the manifest's length in four bytes, the manifest, then every file it names, in its order. */
export function bundle(manifest: Buffer, read: (file: string) => Buffer): Buffer {
  const size = Buffer.alloc(4);
  size.writeUInt32BE(manifest.length);
  return Buffer.concat([size, manifest, ...manifestFiles(JSON.parse(manifest.toString('utf8')) as Manifest).map((ref) => read(ref.file))]);
}
/** The files of a bundle, each checked against the manifest. */
export function unbundle(body: Buffer): { manifest: Manifest; files: Map<string, Buffer> } {
  let offset = 4 + body.readUInt32BE(0);
  const text = body.subarray(4, offset);
  const manifest = JSON.parse(text.toString('utf8')) as Manifest;
  if (!readableFormats.includes(manifest.format)) throw new Error(`The published store has format ${manifest.format}; this version reads ${readableFormats.join(' and ')}.`);
  const files = new Map([['manifest.json', text]]);
  for (const ref of manifestFiles(manifest)) {
    const file = body.subarray(offset, offset += ref.bytes);
    if (createHash('sha256').update(file).digest('hex') !== ref.sha256) throw new Error(`${ref.file} does not match its checksum.`);
    if (!/^[\w.-]+(\/[\w.-]+)?$/.test(ref.file) || ref.file.includes('..')) throw new Error(`Unexpected file name ${ref.file}.`);
    files.set(ref.file, file);
  }
  if (offset !== body.length) throw new Error('The published store has a wrong length.');
  return { manifest, files };
}
