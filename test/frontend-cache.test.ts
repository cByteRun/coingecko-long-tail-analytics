import { beforeEach, expect, it, vi } from 'vitest';

const query = vi.hoisted(() => vi.fn());
vi.mock('@tanstack/react-query', () => ({ useQuery: query, keepPreviousData: vi.fn() }));

import { pack } from '../shared/pack.ts';
import { useMarketPulse, usePulse, useTokenIndex } from '../web/src/lib/api.ts';

beforeEach(() => query.mockReset());

it('polls the shared snapshot every five minutes and disables polling for a pin', () => {
  usePulse('7');
  usePulse('7', 'trending', '42');
  const [live, pinned] = query.mock.calls.map(([options]) => options);
  expect(live.staleTime).toBe(300_000);
  expect(live.refetchInterval({ state: { status: 'success' } })).toBe(300_000);
  expect(pinned.refetchInterval({ state: { status: 'success' } })).toBe(false);
  expect(pinned.refetchInterval({ state: { status: 'error', error: new Error() } })).toBe(15_000);
});

it('enables a personal read only for a qualifying visit and keys it by the snapshot it describes', () => {
  const shared = { data: { meta: { snapshotId: 42, asOf: '2026-12-16T10:00:00Z' } } };
  const matching = { data: { meta: { snapshotId: 42 } } };
  query.mockReturnValueOnce(shared).mockReturnValueOnce(matching);
  expect(useMarketPulse('7', 'trending', undefined, '2026-12-16T08:00:00Z')).toBe(matching);
  const [, [personal]] = query.mock.calls;
  expect(personal.enabled).toBe(true);
  expect(personal.queryKey).toEqual(['pulse', '7', 'trending', '42', '2026-12-16T08:00:00Z']);
  expect(personal.staleTime).toBe(Infinity);
  expect(personal.refetchInterval({ state: { status: 'success' } })).toBe(false);

  query.mockReturnValueOnce(shared).mockReturnValueOnce(matching);
  expect(useMarketPulse('7', 'trending', undefined, '2026-12-16T09:30:00Z')).toBe(shared);
  expect(query.mock.lastCall?.[0].enabled).toBe(false);
});

it('requests the compact projection for the token index', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(pack({ tokens: [] })));
  try {
    useTokenIndex();
    expect(await query.mock.lastCall?.[0].queryFn({})).toEqual({ tokens: [] });
    expect(fetch).toHaveBeenCalledWith('/api/tokens?view=compact&format=packed', expect.any(Object));
  } finally {
    fetch.mockRestore();
  }
});
