import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { unpack } from '../shared/pack.ts';

/** Load-time contracts for token projections, shared cache headers, personal reads and number formatting. */
const row = (mint: string) => ({
  mint, symbol: mint.toUpperCase(), name: mint, state: 'Alive', score: 1, pool: `pool-${mint}`, image: null,
  read: { what: 'a long generated read '.repeat(40) }, why: 'why text', reason: 'reason text', signals: [{ key: 'repetition' }],
  liquidity: { level: 'Inflow', change: 0.2 }, probe: { level: 'High' },
  metrics: { reserveUsd: 50_000, wallets: { h24: 120 }, volume: { h24: 10_000 }, pricePath: Array.from({ length: 24 }, (_, i) => i) },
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
      expect(token.metrics).toMatchObject({ reserveUsd: 50_000, wallets: { h24: 120 }, volume: { h24: 10_000 } });
    }
    const full = await (await app.request('http://app.test/api/tokens')).text();
    expect(JSON.stringify(body).length).toBeLessThan(full.length / 2);
  });

  it('serves the compact shell projection independently of the existing lite view', async () => {
    const response = await app.request('/api/tokens?view=compact');
    const body = await response.json();
    expect(body.tokens[0]).toMatchObject({
      mint: 'aaa', state: 'Alive', liquidity: { level: 'Inflow' },
      metrics: { reserveUsd: 50_000, volume: { h24: 10_000 }, wallets: { h24: 120 } },
    });
    expect(body.tokens[0]).not.toHaveProperty('probe');
    expect(body.tokens[0]).not.toHaveProperty('read');
    const lite = await app.request('/api/tokens?view=lite');
    expect((await lite.json()).tokens[0]).toHaveProperty('probe');
    expect(response.headers.get('etag')).not.toBe(lite.headers.get('etag'));
  });

  it('leaves the full Token Screener list unchanged', async () => {
    const body = await (await app.request('http://app.test/api/tokens')).json();
    expect(body.tokens[0]).toHaveProperty('read');
    expect(body.tokens[0].metrics.pricePath).toHaveLength(24);
    expect(body.tokens[0]).not.toHaveProperty('signals');
  });

  it('sends the same list packed, and smaller', async () => {
    for (const path of ['/api/tokens?', '/api/tokens?view=compact&', '/api/tokens?view=lite&']) {
      const plain = await (await app.request(path)).text();
      const packed = await (await app.request(`${path}format=packed`)).text();
      expect(JSON.stringify(unpack(JSON.parse(packed)))).toBe(plain);
      expect(packed.length).toBeLessThan(plain.length);
    }
  });

  it('answers in Brotli where the client reads it, in gzip where it does not, and as it is otherwise', async () => {
    const read = (encoding?: string) => app.request('/api/tokens', { headers: encoding ? { 'accept-encoding': encoding } : {} });
    const plain = await read();
    expect(plain.headers.get('content-encoding')).toBeNull();
    const browser = await read('gzip, deflate, br, zstd');
    expect(browser.headers.get('content-encoding')).toBe('br');
    expect(browser.headers.get('vary')).toBe('Accept-Encoding');
    expect(browser.headers.get('etag')).toBe(plain.headers.get('etag'));
    expect(brotliDecompressSync(Buffer.from(await browser.arrayBuffer())).toString()).toBe(await plain.text());
    expect((await read('gzip')).headers.get('content-encoding')).toBe('gzip');
    expect((await read('gzip, br;q=0')).headers.get('content-encoding')).toBe('gzip');
  });
});

describe('response limit', () => {
  it('streams a body over 4 MB to a client without compression, unchanged', async () => {
    const { Hono } = await import('hono');
    const { brotli } = await import('../server/brotli.ts');
    const large = { text: 'é'.repeat(2_100_000) };
    const server = new Hono().use(brotli).get('/large', (c) => c.json(large));
    const reader = (await server.request('/large')).body!.getReader();
    const chunks: Uint8Array[] = [];
    for (let next = await reader.read(); !next.done; next = await reader.read()) chunks.push(next.value);
    expect(chunks.length).toBeGreaterThan(60);
    expect(Buffer.concat(chunks).toString()).toBe(JSON.stringify(large));
  });
});

describe('edge cache', () => {
  it('keeps shared snapshot reads fresh for 20 minutes at the edge and two minutes in the browser', async () => {
    for (const path of ['/api/tokens', '/api/tokens?view=lite', '/api/tokens?view=compact', '/api/liquidity']) {
      const response = await app.request(`http://app.test${path}`);
      expect(response.headers.get('cache-control'), path).toBe('private, max-age=120');
      expect(response.headers.get('cdn-cache-control'), path).toBe('public, s-maxage=1200, stale-while-revalidate=300');
    }
  });

  it('keeps them at the edge until the next deployment when the store ships with it', async () => {
    vi.stubEnv('VERCEL', '1');
    try {
      const response = await app.request('http://app.test/api/tokens?view=compact');
      expect(response.headers.get('cdn-cache-control')).toBe('public, s-maxage=604800, stale-while-revalidate=0');
    } finally {
      vi.unstubAllEnvs();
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
      expect(response.headers.get('cache-control'), path).toBe('no-store');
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
