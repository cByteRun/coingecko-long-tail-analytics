import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Metrics, State } from '../shared/types.ts';
import type { StoredState, StoredToken } from '../server/storage/format.ts';

/** An empty throwaway snapshot store for this test file. Rows in it are synthetic. */
export function useTemporaryStore() {
  const directory = join(mkdtempSync(join(tmpdir(), 'snapshot-store-')), 'store');
  process.env.STORE_DIR = directory;
  delete process.env.VERCEL;
  return directory;
}
export const token = (mint: string, more: Partial<StoredToken> = {}): StoredToken => ({
  mint, pool: `${mint}-pool`, symbol: mint.toUpperCase(), name: mint, image: null, dex: 'raydium', launchpad: 'Unknown', sector: 'Unclassified',
  poolCreatedAt: null, firstSeenAt: '2026-12-01T00:00:00.000Z', sources: [], ...more,
});
export const state = (mint: string, name: State, metrics: Partial<Metrics> = {}): StoredState => ({
  mint, state: name, score: 0, trendingRank: null, signals: [], code: null, why: '', metrics: {
    priceUsd: null, pricePath: [], priceChange24h: null, marketCapUsd: null, fdvUsd: null, reserveUsd: 1000,
    volume: { m5: null, h1: null, h6: null, h24: null }, trades: { h1: null, h6: null, h24: null }, wallets: { h1: null, h6: null, h24: null },
    buys24h: null, sells24h: null, buyers24h: null, sellers24h: null, ...metrics,
  },
});
export const payload = { trending: [], requests: 0, errors: [] };
