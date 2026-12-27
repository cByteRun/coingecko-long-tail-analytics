import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import { LRUCache } from 'lru-cache';

/**
 * Files of the snapshot store, docs/ARCHITECTURE.md#storage. `manifest.json` names every other file; those are gzipped
 * JSON with a part of their SHA-256 in the name, so a file never changes after it is written. A write puts the new files
 * first and replaces the manifest last, so a reader sees the store before the write or after it, never between.
 */
export class StoreUnavailable extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause });
    this.name = 'StoreUnavailable';
  }
}

export interface FileRef { file: string; bytes: number; sha256: string }

export const storeDir = () => process.env.STORE_DIR?.trim() || join(process.cwd(), 'data/store');
/** A Vercel function reads the files shipped with its deployment and cannot change them. */
export const storeWritable = () => !process.env.VERCEL;

const zip = promisify(gzip);
const unzip = promisify(gunzip);

/** Parsed files by name. A name fixes the content, so an entry never goes stale; the limits only bound memory. */
const parsed = {
  snapshots: new LRUCache<string, Promise<unknown>>({ max: 12 }),
  tokens: new LRUCache<string, Promise<unknown>>({ max: 1 }),
  info: new LRUCache<string, Promise<unknown>>({ max: 1 }),
  timeline: new LRUCache<string, Promise<unknown>>({ max: 1 }),
  history: new LRUCache<string, Promise<unknown>>({ max: 8 }),
  moves: new LRUCache<string, Promise<unknown>>({ max: 10 }),
  reports: new LRUCache<string, Promise<unknown>>({ max: 1 }),
  evidence: new LRUCache<string, Promise<unknown>>({ max: 8 }),
};
export type FileKind = keyof typeof parsed;

/** Read a file named by the manifest. `shape` turns the stored JSON into what callers use, once per file. */
export function readStored<T>(kind: FileKind, ref: FileRef, shape: (value: any) => T = (value) => value): Promise<T> {
  const key = join(storeDir(), ref.file);
  let entry = parsed[kind].get(key) as Promise<T> | undefined;
  if (!entry) {
    entry = readFile(key).then((body) => unzip(body)).then((body) => shape(JSON.parse(body.toString('utf8'))))
      .catch((error) => {
        parsed[kind].delete(key);
        throw new StoreUnavailable(`Cannot read ${ref.file} from the snapshot store.`, error);
      });
    parsed[kind].set(key, entry);
  }
  return entry;
}

/** Write gzipped JSON under `<name>-<hash>.json.gz` and return its manifest entry. */
export async function writeStored(name: string, value: unknown): Promise<FileRef> {
  const body = await zip(JSON.stringify(value), { level: 9 });
  const sha256 = createHash('sha256').update(body).digest('hex');
  const file = `${name}-${sha256.slice(0, 12)}.json.gz`;
  const path = join(storeDir(), file);
  if (!existsSync(path)) await replaceFile(path, body);
  return { file, bytes: body.length, sha256 };
}

export async function replaceFile(path: string, body: string | Buffer) {
  await mkdir(dirname(path), { recursive: true });
  const draft = `${path}.${randomUUID()}.tmp`;
  await writeFile(draft, body);
  await rename(draft, path);
}

/** Delete store files the manifest no longer names. Only the store's own folders are looked at. */
export async function sweep(kept: Set<string>) {
  for (const folder of ['', ...Object.keys(parsed)]) {
    const names = await readdir(join(storeDir(), folder)).catch(() => [] as string[]);
    for (const name of names) {
      const file = folder ? `${folder}/${name}` : name;
      if (/-[0-9a-f]{12}\.json\.gz(\..+\.tmp)?$/.test(name) && !kept.has(file)) await rm(join(storeDir(), file), { force: true });
    }
  }
}

/** One process writes at a time: `<store>.lock` holds its PID. A lock left by a process that is gone is taken over. */
export function lockStore(): () => void {
  const lock = `${storeDir()}.lock`;
  const take = () => writeFileSync(lock, String(process.pid), { flag: 'wx' });
  try {
    take();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    const owner = Number(readFileSync(lock, 'utf8'));
    if (owner !== process.pid && alive(owner)) throw new StoreUnavailable(`The snapshot store is being written by process ${owner}. Try again when it finishes.`);
    rmSync(lock, { force: true });
    take();
  }
  return () => rmSync(lock, { force: true });
}
function alive(pid: number) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (error) { return (error as NodeJS.ErrnoException).code === 'EPERM'; }
}

export const manifestPath = () => join(storeDir(), 'manifest.json');
/** Identity of the manifest file on disk: it changes with every write, also one made by another process. */
export function manifestStamp(): string | null {
  try {
    const { mtimeMs, ino, size } = statSync(manifestPath());
    return `${manifestPath()}|${mtimeMs}|${ino}|${size}`;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new StoreUnavailable('Cannot read the snapshot store manifest.', error);
  }
}
