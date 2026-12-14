import { expect, it, vi } from 'vitest';
import { invalidateReads, readCache } from '../server/read-cache.ts';

it('shares pending reads without sharing results between keys', async () => {
  const read = readCache<string>(3, 1000);
  const load = vi.fn(async () => 'first');
  const [first, repeated, second] = await Promise.all([
    read('first', load),
    read('first', load),
    read('second', async () => 'second'),
  ]);
  expect([first, repeated, second]).toEqual(['first', 'first', 'second']);
  expect(await read('first', load)).toBe('first');
  expect(load).toHaveBeenCalledTimes(1);
});

it('lets callers retry a failed read', async () => {
  const read = readCache<number>(2, 1000);
  await expect(read('key', async () => { throw new Error('unavailable'); })).rejects.toThrow('unavailable');
  await expect(read('key', async () => 42)).resolves.toBe(42);
});

it('drops cached reads on invalidation and keeps no result computed before it', async () => {
  const read = readCache<string>(3, 60_000);
  expect(await read('key', async () => 'old')).toBe('old');
  invalidateReads();
  let release!: (value: string) => void;
  const slow = read('key', () => new Promise<string>((resolve) => { release = resolve; }));
  invalidateReads();
  // A read that starts after the change does not join the one that started before it.
  const fresh = read('key', async () => 'new');
  release('stale');
  expect(await slow).toBe('stale');
  expect(await fresh).toBe('new');
  expect(await read('key', async () => 'unexpected')).toBe('new');
});
