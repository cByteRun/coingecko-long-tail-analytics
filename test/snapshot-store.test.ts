import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync, zstdDecompressSync } from 'node:zlib';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import type { State } from '../shared/types.ts';
import { unpack } from '../shared/pack.ts';
import { lockStore } from '../server/storage/files.ts';
import { keptSnapshots, manifestFiles } from '../server/storage/format.ts';
import { history, readManifest, snapshot, tokens, writeStore } from '../server/storage/store.ts';
import { heldSince, moveChecks, observationsNear, recentTransitions, rowsOf, snapshotHistory, stateReadings, tokenHistory } from '../server/store.ts';
import { payload, state, token, useTemporaryStore } from './helpers.ts';

const directory = useTemporaryStore();
const hour = 3600000;
const start = Date.UTC(2026, 11, 1, 0, 7);
const list = (hours: number) => Array.from({ length: hours }, (_, index) => ({ id: index + 1, asOf: new Date(start + index * hour).toISOString() }));

describe('keptSnapshots', () => {
  const all = list(40 * 24);
  const kept = keptSnapshots(all);
  const times = all.filter(({ id }) => kept.has(id)).map(({ asOf }) => Date.parse(asOf));
  const latest = times.at(-1)!;

  it('keeps every hot snapshot, then a 6h grid, then one a day, and nothing past the window', () => {
    const between = (from: number, to: number) => times.filter((at) => latest - at >= from * hour && latest - at < to * hour);
    expect(between(0, m.history.hotHours).length).toBe(m.history.hotHours);
    expect(between(4 * 24, 13 * 24).length).toBe(9 * 4);
    expect(between(16 * 24, 34 * 24).length).toBe(18);
    expect(latest - times[0]).toBeLessThanOrEqual(m.history.days * 24 * hour);
  });
  it('leaves a snapshot 6h and 24h before the last two days and before each one of the 6h grid', () => {
    const grid = (time: number) => latest - time >= (m.history.hotHours + 6) * hour && latest - time < (m.history.slotDays - 2) * 24 * hour;
    for (const at of times.filter((time) => latest - time <= 48 * hour || grid(time))) {
      for (const hours of [6, 24]) {
        const nearest = Math.min(...times.map((time) => Math.abs(at - time - hours * hour)));
        expect(nearest).toBeLessThanOrEqual(m.liquidityFlow.toleranceHours * hour);
      }
    }
  });
  it('thins nothing more when thinned again or after an outage', () => {
    const once = all.filter(({ id }) => kept.has(id));
    expect(keptSnapshots(once)).toEqual(kept);
  });
});

describe('snapshot store', () => {
  const states: State[] = ['Alive', 'Alive', 'Declining', 'Declining', 'Zombie'];
  beforeAll(async () => {
    // Five days of 6h snapshots: the first ones leave the hot window and are thinned to one a slot; `gone` is read once.
    for (let index = 0; index < 40; index++) {
      const now = states[Math.min(index, states.length - 1)];
      const before = index ? states[Math.min(index - 1, states.length - 1)] : now;
      await writeStore(async (draft) => {
        const tokens = await draft.tokens();
        if (!index) for (const mint of ['a', 'gone']) tokens.set(mint, token(mint));
        return draft.addSnapshot({
          asOf: new Date(start + index * 3 * hour), source: 'test', payload,
          rows: [state('a', now, { reserveUsd: 1000 + index }), ...(index ? [] : [state('gone', 'Alive')])],
          moves: before === now ? [] : [{ mint: 'a', from: before, to: now, reason: 'r' }],
        });
      });
    }
  });

  it('keeps every reading of a thinned history in the timeline, and full metrics for the stored snapshots', async () => {
    const until = new Date(start + 200 * hour);
    const full = await snapshotHistory();
    expect(full.length).toBeLessThan(40);
    expect((await stateReadings('a', until)).length).toBe(40);
    expect((await tokenHistory('a')).length).toBe(full.length);
    expect((await heldSince(['a'], until)).get('a')).toEqual({ since: new Date(start + 12 * hour).toISOString(), snapshots: 35 });
    expect((await rowsOf(full[0].id))[0]).toMatchObject({ mint: 'a', state: 'Zombie', previousState: 'Declining', metrics: { reserveUsd: 1039 } });
  });
  it('keeps the last reading of a token that was not seen again: the next snapshot classifies against it', async () => {
    expect((await tokenHistory('gone')).map(({ state: name }) => name)).toEqual(['Alive']);
  });
  it('keeps the metrics on both sides of a move after its snapshots are thinned', async () => {
    const [last, first] = await recentTransitions(10);
    expect([first.from, first.to, last.to]).toEqual(['Alive', 'Declining', 'Zombie']);
    expect(first.changes?.find(({ label }) => label === 'Pool reserve')).toBeTruthy();
    expect((await moveChecks(new Date(0), new Date(start + 200 * hour))).map(({ check }) => check)).toEqual(['held', 'held']);
  });
  it('reads the observation nearest 6h before', async () => {
    const latest = (await snapshotHistory())[0].asOf.getTime();
    const near = await observationsNear(['a', 'none'], new Date(latest - 6 * hour), hour);
    expect([...near.keys()]).toEqual(['a']);
    expect(near.get('a')!.asOf.getTime()).toBe(latest - 6 * hour);
  });
  it('leaves only files the manifest names, and publishes nothing from a write that fails', async () => {
    const before = await readManifest();
    const files = () => readdirSync(directory, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).length;
    expect(files()).toBe(manifestFiles(before).length + 1);
    await expect(writeStore(async (draft) => { (await draft.tokens()).clear(); throw new Error('stop'); })).rejects.toThrow('stop');
    expect(await readManifest()).toEqual(before);
    expect((await rowsOf(before.snapshots.at(-1)!.id)).length).toBe(1);
    expect(existsSync(`${directory}.lock`)).toBe(false);
  });
  it('refuses a second writer while its process is alive and takes over a stale lock', () => {
    writeFileSync(`${directory}.lock`, String(process.ppid));
    expect(() => lockStore()).toThrow(/being written by process/);
    writeFileSync(`${directory}.lock`, '2147483646');
    const release = lockStore();
    expect(readFileSync(`${directory}.lock`, 'utf8')).toBe(String(process.pid));
    release();
  });
  it('reads a format 1 store, and the next write converts every file to the same values', async () => {
    const manifest = structuredClone(await readManifest());
    const columns = (rows: Record<string, unknown>[]) => ({ columns: Object.keys(rows[0]), rows: rows.map((row) => Object.values(row)) });
    for (const ref of manifestFiles(manifest)) {
      const path = `${directory}/${ref.file}`;
      let value: any = unpack(JSON.parse(zstdDecompressSync(readFileSync(path)).toString()));
      if (ref.file.startsWith('tokens')) value = columns(value);
      if (ref.file.startsWith('snapshots')) value = { ...value, rows: columns(value.rows) };
      const body = gzipSync(JSON.stringify(value));
      const sha256 = createHash('sha256').update(body).digest('hex');
      rmSync(path);
      Object.assign(ref, { file: ref.file.replace(/-[0-9a-f]{12}\.json\.zst$/, `-${sha256.slice(0, 12)}.json.gz`), bytes: body.length, sha256 });
      writeFileSync(`${directory}/${ref.file}`, body);
    }
    writeFileSync(`${directory}/manifest.json`, JSON.stringify({ ...manifest, format: 1 }));

    const all = async () => JSON.stringify([[...await tokens()], await history('a'), await recentTransitions(10), await stateReadings('a', new Date(start + 200 * hour)),
      await Promise.all((await readManifest()).snapshots.map(({ id }) => snapshot(id)))]);
    const before = await all();
    expect((await readManifest()).format).toBe(1);
    await writeStore(async () => undefined);
    const after = await readManifest();
    expect(after.format).toBe(2);
    expect(manifestFiles(after).every(({ file }) => file.endsWith('.json.zst'))).toBe(true);
    expect(readdirSync(directory, { recursive: true }).filter((name) => String(name).endsWith('.gz'))).toEqual([]);
    expect(await all()).toBe(before);
  });
  it('does not write on a hosted deployment', async () => {
    vi.stubEnv('VERCEL', '1');
    await expect(writeStore(async () => 1)).rejects.toThrow(/does not write/);
    vi.unstubAllEnvs();
  });
});
