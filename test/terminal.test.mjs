import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { saveSnapshot } from '../src/database.js';
import { rotation } from '../src/market/history.js';
import { launchSurvival } from '../src/dex/survival.js';

const first = 'So11111111111111111111111111111111111111112';
const second = '11111111111111111111111111111111';
const pool = (address, volume, mint = address) => ({
  address, mint, name: address, reserveUsd: 18000,
  volumeUsd: { h24: volume }, priceChangePct: {}, trades24h: {},
});
const baseline = {
  schemaVersion: 2, asOf: '2026-12-08T10:00:00.000Z', pools: [pool(first, 25), pool(second, 75)],
  sectorIndex: { [first]: 'Solana' }, source: { provider: 'CoinGecko Onchain API' },
};
const current = {
  ...baseline, asOf: '2026-12-09T10:00:00.000Z',
  pools: [pool(first, 50), pool(second, 50), pool('unmatched', 100)],
};

test('rotation uses matched pools and retains the wider denominator for the current sample', () => {
  const result = rotation(current, baseline);
  const solana = result.sectors.find((sector) => sector.name === 'Solana');
  assert.equal(solana.share, 25);
  assert.equal(solana.delta, 25);
  assert.equal(solana.previousShare, 25);
  assert.equal(solana.currentShare, 50);
  assert.equal(solana.drivers[0].delta, 25);
  assert.equal(solana.drivers[0].previousVolume, 25);
  assert.equal(result.comparison.matched, 2);
  assert.equal(result.comparison.excluded, 1);
  assert.equal(result.comparison.inputs[0].priorVolume, 25);
  assert.equal(rotation(current, null).sectors[0].delta, null);
});

test('provider downtime and a missing local key produce distinct messages', async (t) => {
  const key = process.env.COINGECKO_API;
  t.after(() => {
    if (key === undefined) delete process.env.COINGECKO_API;
    else process.env.COINGECKO_API = key;
  });
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const request = globalThis.fetch;
  const url = 'http://127.0.0.1:' + server.address().port + '/api/pool/' + first + '/candles';
  delete process.env.COINGECKO_API;
  const missing = await request(url);
  assert.equal(missing.status, 503);
  assert.match((await missing.json()).error, /Set COINGECKO_API/);
  process.env.COINGECKO_API = 'local-test';
  t.mock.method(globalThis, 'fetch', async () => new Response('{}', { status: 503 }));
  const outage = await request(url);
  assert.equal(outage.status, 503);
  assert.match((await outage.json()).error, /temporarily unavailable/);
});

test('REST validates input and snapshots remain reproducible after refresh', async (t) => {
  process.env.ALPHA_DB_PATH = ':memory:';
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const root = 'http://127.0.0.1:' + server.address().port;
  assert.equal(await fetch(root + '/api/market').then((response) => response.json()), null);
  assert.equal((await fetch(root + '/api/token/invalid')).status, 400);
  assert.equal((await fetch(root + '/api/pools/refresh', { method: 'POST', headers: { Origin: 'https://other.example' } })).status, 403);
  saveSnapshot(baseline);
  saveSnapshot({ ...current, tokenMarkets: { tokens: [] } });
  const view = await fetch(root + '/api/market').then((response) => response.json());
  assert.equal(view.pools.length, current.pools.length);
  assert.equal(Object.hasOwn(view, 'tokenMarkets'), false);
  const survival = await fetch(root + '/api/survival').then((response) => response.json());
  assert.deepEqual(survival.map(({ days, observed, survived }) => [days, observed, survived]), [[7, 0, 0], [30, 0, 0]]);
  saveSnapshot({ ...current, asOf: '2026-12-10T10:00:00.000Z', pools: [pool(first, 900)] });
  const response = await fetch(root + '/api/reports', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sector: 'Solana', asOf: current.asOf }),
  });
  assert.equal(response.status, 201);
  const report = await response.json();
  assert.equal(report.snapshot.comparison.inputs.length, 2);
  assert.equal(report.summary.volume, 50);
  assert.equal(report.snapshot.asOf, current.asOf);
  const missing = await fetch(root + '/api/reports', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sector: 'Solana', asOf: '2026-12-08T12:00:00.000Z' }),
  });
  assert.equal(missing.status, 409);
  const saved = await fetch(root + '/api/reports/' + report.id).then((entry) => entry.json());
  assert.deepEqual(saved, report);
  assert.equal((await fetch(root + '/report/' + report.id)).status, 200);
});

test('launch survival reports the next target and uses only in-window reserve observations', () => {
  const createdAt = '2026-11-01T12:00:00.000Z';
  const day7 = '2026-11-08T12:00:00.000Z';
  const day30 = '2026-12-01T12:00:00.000Z';
  saveSnapshot({ ...baseline, asOf: createdAt, launches: [{ address: first, createdAt }] });
  saveSnapshot({ ...baseline, asOf: day7, launchChecks: [{ address: first, reserveUsd: 10000 }] });
  saveSnapshot({ ...baseline, asOf: '2026-12-01T10:00:00.000Z', launchChecks: [{ address: first, reserveUsd: 15000 }] });
  const before = launchSurvival(Date.parse('2026-11-08T11:59:59.000Z'));
  assert.deepEqual(before.map(({ tracked, eligible, nextTargetAt }) => [tracked, eligible, nextTargetAt]),
    [[1, 0, day7], [1, 0, day30]]);
  const after = launchSurvival(Date.parse(day30));
  assert.deepEqual(after.map(({ eligible, observed, survived, nextTargetAt }) => [eligible, observed, survived, nextTargetAt]),
    [[1, 1, 1, null], [1, 0, 0, null]]);
});
