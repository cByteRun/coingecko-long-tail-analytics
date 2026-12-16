import { describe, expect, it, vi } from 'vitest';

/**
 * Load-time contracts. The shell, memory bar, ticker and Feed lanes read `/api/tokens?view=lite`, which must leave out
 * the per-row texts the full Token Screener list carries; shared snapshot reads may sit on the edge cache, reads of one
 * reader never; and the cached number formatter must print what the per-call formatter printed.
 * Database and network are mocked.
 */

const row = (mint: string) => ({
  mint, symbol: mint.toUpperCase(), name: mint, state: 'Alive', score: 1, pool: `pool-${mint}`, image: null,
  read: { what: 'a long generated read '.repeat(40) }, why: 'why text', reason: 'reason text', signals: [{ key: 'repetition' }],
  liquidity: { level: 'Inflow', change: 0.2 }, probe: { level: 'High' },
  metrics: { reserveUsd: 50_000, wallets: 120, volume: { h24: 10_000 }, pricePath: Array.from({ length: 24 }, (_, i) => i) },
});
const screener = { meta: { asOf: '2026-12-15T09:45:00.000Z' }, snapshotId: 7, outcomes: {}, context: { headline: 'x' }, tokens: [row('aaa'), row('bbb')] };

vi.mock('../server/views/cached.ts', async (original) => ({
  ...(await original<typeof import('../server/views/cached.ts')>()),
  syncReads: async () => {},
  warmReads: async () => {},
  cachedScreener: async () => screener,
  cachedLiquidity: async () => ({ counts: {} }),
}));
vi.mock('../server/store.ts', async (original) => ({
  ...(await original<typeof import('../server/store.ts')>()),
  latestSnapshot: async () => null,
  meta: async () => ({ asOf: null, source: 'pro', snapshots: 0, collecting: false, methodology: 'test' }),
}));

const { app } = await import('../server/app.ts');
const { usd } = await import('../web/src/lib/format.ts');

describe('token index', () => {
  it('drops the generated texts, signal evidence and price path, and keeps what the shell reads', async () => {
    const response = await app.request('http://app.test/api/tokens?view=lite');
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(Object.keys(body).sort()).toEqual(['meta', 'snapshotId', 'tokens']);
    for (const token of body.tokens) {
      for (const key of ['read', 'why', 'reason', 'signals']) expect(token).not.toHaveProperty(key);
      expect(token.metrics).not.toHaveProperty('pricePath');
      expect(token).toMatchObject({ state: 'Alive', pool: expect.any(String), liquidity: { level: 'Inflow' }, probe: { level: 'High' } });
      expect(token.metrics).toMatchObject({ reserveUsd: 50_000, wallets: 120, volume: { h24: 10_000 } });
    }
    const full = await (await app.request('http://app.test/api/tokens')).text();
    expect(JSON.stringify(body).length).toBeLessThan(full.length / 2);
  });

  it('leaves the full Token Screener list unchanged', async () => {
    const body = await (await app.request('http://app.test/api/tokens')).json();
    expect(body.tokens[0]).toHaveProperty('read');
    expect(body.tokens[0].metrics.pricePath).toHaveLength(24);
    expect(body.tokens[0]).not.toHaveProperty('signals');
  });
});

describe('edge cache', () => {
  it('lets the edge keep shared snapshot reads and keeps the browser revalidating', async () => {
    for (const path of ['/api/tokens', '/api/tokens?view=lite', '/api/liquidity']) {
      const response = await app.request(`http://app.test${path}`);
      expect(response.headers.get('cache-control'), path).toBe('private, no-cache');
      expect(response.headers.get('cdn-cache-control'), path).toMatch(/^public, s-maxage=\d+, stale-while-revalidate=\d+$/);
    }
  });

  it('revalidates the lite response without a body and keeps a separate full-list ETag', async () => {
    const fullUrl = 'http://app.test/api/tokens';
    const liteUrl = fullUrl + '?view=lite';
    const lite = await app.request(liteUrl);
    const etag = lite.headers.get('etag');
    expect(etag).toMatch(/^W\//);
    const headers = { 'if-none-match': etag! };

    const unchanged = await app.request(liteUrl, { headers });
    expect(unchanged.status).toBe(304);
    expect(await unchanged.text()).toBe('');

    const full = await app.request(fullUrl, { headers });
    expect(full.status).toBe(200);
    expect(full.headers.get('etag')).not.toBe(etag);
  });

  it('never keeps a read tied to one reader on the edge', async () => {
    for (const path of ['/api/tokens?movedSince=2026-12-14T09:00:00.000Z', '/api/tokens?view=lite&since=2026-12-14T09:00:00.000Z', '/api/tokens?mints=aaa', '/api/feed?read=2026-12-14T09:00:00.000Z']) {
      const response = await app.request(`http://app.test${path}`);
      expect(response.headers.get('cdn-cache-control'), path).toBeNull();
    }
    const wallet = await app.request('http://app.test/api/wallet', { method: 'POST' });
    expect(wallet.headers.get('cdn-cache-control')).toBeNull();
  });
});

describe('usd formatter', () => {
  it('prints what a new Intl.NumberFormat per call printed', () => {
    const fresh = (value: number, digits: number) => '$' + new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: digits }).format(value);
    for (const [value, digits] of [[1_234, 1], [56_789, 1], [1_250_000, 2], [987_654_321, 0], [12_000, 1]] as const) {
      expect(usd(value, digits)).toBe(fresh(value, digits));
      expect(usd(-value, digits)).toBe('-' + fresh(value, digits));
    }
    expect(usd(42.5)).toBe('$42.50');
    expect(usd(null)).toBe('—');
  });
});
