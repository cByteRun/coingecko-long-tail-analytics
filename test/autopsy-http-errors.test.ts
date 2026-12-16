import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../server/app.ts';
import { CoinGeckoError } from '../server/coingecko.ts';
import { DatabaseUnavailable } from '../server/db/client.ts';
import { cachedAutopsy, syncReads } from '../server/views/cached.ts';

vi.mock('../server/views/cached.ts', async (importOriginal) => ({
  ...await importOriginal<typeof import('../server/views/cached.ts')>(),
  cachedAutopsy: vi.fn(),
  syncReads: vi.fn(),
}));

const mint = 'Qs37PWxDELar6hguZk5yo7Tp1rmaPUrxbZ9b2U6pump';
const move = '2026-12-14T22:20:21.939Z';
const path = `/api/tokens/${mint}?snapshot=2292&move=${encodeURIComponent(move)}`;

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe('pinned Token Autopsy HTTP errors', () => {
  it('returns an uncached 503 when the snapshot database is unavailable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(syncReads).mockRejectedValueOnce(new DatabaseUnavailable(new Error('quota exceeded')));

    const response = await app.request(path);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'Snapshot database is temporarily unavailable. Try again shortly.' });
    expect(response.headers.get('cdn-cache-control')).toBeNull();
    expect(cachedAutopsy).not.toHaveBeenCalled();
  });

  it.each([
    [new CoinGeckoError(429, 'upstream rate limit'), 429, 'CoinGecko rate limit reached. Try again in a minute.'],
    [new CoinGeckoError(502, 'upstream failed'), 502, 'Unable to retrieve CoinGecko data. Try again shortly.'],
    [Object.assign(new Error('internal failure'), { status: 429 }), 500, 'Unable to complete this request. Try again shortly.'],
  ])('classifies %s as HTTP %i', async (error, status, message) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(cachedAutopsy).mockRejectedValueOnce(error);

    const response = await app.request(path);
    expect(cachedAutopsy).toHaveBeenCalledExactlyOnceWith(mint, 2292, move);
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: message });
  });
});
