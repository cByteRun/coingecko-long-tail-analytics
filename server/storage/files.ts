import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { constants, gunzip, zstdCompress, zstdDecompress } from 'node:zlib';
import { LRUCache } from 'lru-cache';
import { pack, unpack } from '../../shared/pack.ts';
import { fromFormat1 } from './format.ts';

/**
 * Files of the snapshot store, docs/ARCHITECTURE.md#storage. `manifest.json` names every other file; those are JSON
 * packed by shared/pack.ts and compressed with Zstandard, with a part of their SHA-256 in the name, so a file never
 * changes after it is written. A write puts the new files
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

const compress = promisify(zstdCompress);
const decompress = promisify(zstdDecompress);
const unzip = promisify(gunzip);
/** Level 19 takes seconds per large file and saves two percent more. */
const level = 12;

/** The JSON value of a stored file. A `.json.gz` file is of store format 1, docs/ARCHITECTURE.md#storage. */
async function decode(kind: FileKind, file: string, body: Buffer): Promise<unknown> {
  if (file.endsWith('.json.gz')) return fromFormat1(kind, JSON.parse((await unzip(body)).toString('utf8')));
  return unpack(JSON.parse((await decompress(body)).toString('utf8')));
}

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
    entry = readFile(key).then((body) => decode(kind, ref.file, body)).then(shape)
      .catch((error) => {
        parsed[kind].delete(key);
        throw new StoreUnavailable(`Cannot read ${ref.file} from the snapshot store.`, error);
      });
    parsed[kind].set(key, entry);
  }
  return entry;
}

/** Write packed JSON under `<name>-<hash>.json.zst` and return its manifest entry. */
export async function writeStored(name: string, value: unknown): Promise<FileRef> {
  const body = await compress(JSON.stringify(pack(value)), { params: { [constants.ZSTD_c_compressionLevel]: level } });
  const sha256 = createHash('sha256').update(body).digest('hex');
  const file = `${name}-${sha256.slice(0, 12)}.json.zst`;
  const path = join(storeDir(), file);
  if (!existsSync(path)) await replaceFile(path, body);
  return { file, bytes: body.length, sha256 };
}

/** Write a format 1 file again in the current format and return its new entry. The values must read back the same. */
export async function convertStored(ref: FileRef): Promise<FileRef> {
  const name = ref.file.replace(/-[0-9a-f]{12}\.json\.gz$/, '');
  const kind = (name.includes('/') ? name.split('/')[0] : name) as FileKind;
  const read = async ({ file, sha256 }: FileRef) => {
    const body = await readFile(join(storeDir(), file));
    if (createHash('sha256').update(body).digest('hex') !== sha256) throw new StoreUnavailable(`${file} does not match its checksum.`);
    return decode(kind, file, body);
  };
  const before = await read(ref);
  const converted = await writeStored(name, before);
  if (JSON.stringify(await read(converted)) !== JSON.stringify(before)) throw new StoreUnavailable(`${ref.file} does not read the same after conversion.`);
  return converted;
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
      if (/-[0-9a-f]{12}\.json\.(gz|zst)(\..+\.tmp)?$/.test(name) && !kept.has(file)) await rm(join(storeDir(), file), { force: true });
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
