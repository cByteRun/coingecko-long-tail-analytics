import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { tokenRead } from '../server/copy/read.ts';
import { exitEstimate } from '../server/exit.ts';
import { ExitPositionScale } from '../web/src/components/read';
import { flowsOf, flowTrack } from '../server/lifecycle/liquidity.ts';
import { classify } from '../server/lifecycle/classify.ts';
import { poolAge, scoreOf, zombieSignals } from '../server/detectors/zombie.ts';
import { buildReport } from '../server/media/daily.ts';
import { survival } from '../server/views/survival.ts';
import { plain } from '../shared/marks.ts';
import { marketTopicModel } from '../server/media/card.ts';
import { app } from '../server/app.ts';
import { normalizeList, mainPool } from '../server/universe/pools.ts';
import type { LiquidityMap, TokenIndex, TokenRow } from '../shared/types.ts';
import { attributedPost, researchBrief, researchPost } from '../web/src/lib/format';
import { xLength, xLimit } from '../shared/share.ts';
import { Watchlist } from '../web/src/screens/Watchlist';
import { InsightRail } from '../web/src/components/insights';
import { HotPanel } from '../web/src/components/hot';
import { TooltipProvider } from '../web/src/components/ui/tooltip';
import { FlowDetail, FlowTrackBars, LiquidityMapPanel } from '../web/src/components/liquidity';

const store = vi.hoisted(() => ({
  rowsOf: vi.fn(), snapshotNear: vi.fn(), snapshotHistory: vi.fn(),
  dataVersion: vi.fn().mockResolvedValue('math-spec-test'),
}));
vi.mock('../server/store.ts', async (importOriginal) => ({
  ...await importOriginal<typeof import('../server/store.ts')>(),
  ...store,
  meta: async (snapshot: { id: number; asOf: Date }) => ({
    asOf: snapshot.asOf.toISOString(), snapshotId: snapshot.id, source: 'pro', snapshots: 2,
    collecting: false, methodology: 'fixture',
  }),
  latestSnapshot: async () => ({ id: 42, asOf: new Date('2026-12-15T12:00:00Z') }),
  lifecycleMoves: async () => [],
  recentTransitions: async () => [],
  trendingSeries: async () => [],
  heldSince: async () => new Map(),
  moveChecks: async () => [],
  outcomeTable: async () => undefined,
  screenerTransitionCounts: async () => ({ reviving: 0, classified: 0 }),
}));

const saved = vi.hoisted(() => ({ mints: [] as string[] }));
vi.mock('../web/src/lib/saved.ts', async (importOriginal) => ({
  ...await importOriginal<typeof import('../web/src/lib/saved.ts')>(),
  useWatchlist: () => saved.mints,
}));

const now = { id: 42, asOf: new Date('2026-12-15T12:00:00Z') };
const then = { id: 41, asOf: new Date('2026-12-15T06:00:00Z') };
const mint = (index: number) => '1'.repeat(31) + index;
const pool = (index: number) => 'J' + '1'.repeat(42) + index;

// Illustrative CoinGecko payloads. Symbols collide, and the snapshots intentionally return different row orders.
function responseRow(index: number, poolIndex: number, reserve: number, price = 1, active = true) {
  return {
    attributes: {
      address: pool(poolIndex), name: 'DUP / SOL', reserve_in_usd: String(reserve),
      base_token_price_usd: String(price), price_change_percentage: { h24: '80' },
      pool_created_at: '2026-12-01T00:00:00Z', volume_usd: { h1: '20000', h24: '400000' },
      transactions: { h24: { buys: active ? 600 : 0, sells: active ? 400 : 0, buyers: 900, sellers: 600, unique_traders: 1500 } },
    },
    relationships: { base_token: { data: { id: `solana_${mint(index)}` } }, dex: { data: { id: 'pumpswap' } } },
  };
}
function observations(data: ReturnType<typeof responseRow>[]): TokenRow[] {
  return normalizeList({ data }).map((row) => ({
    ...row, metrics: { ...row.metrics, pool: row.pool }, launchpad: 'Pump.fun', sector: 'Meme',
    firstSeenAt: then.asOf.toISOString(), sources: [], trendingRank: null, previousState: null, changedAt: null,
    state: row.mint === mint(1) ? 'Zombie' : 'Alive', code: row.mint === mint(1) ? 'STATE_ZOMBIE' : 'STATE_ALIVE',
    score: row.mint === mint(1) ? 3 : 0, signals: [], why: '', reason: '',
  }));
}
const render = (node: ReactNode, client = new QueryClient(), path = '/') => renderToStaticMarkup(
  <QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><TooltipProvider>{node}</TooltipProvider></MemoryRouter></QueryClientProvider>,
);

describe('MATH_SPEC evidence from CoinGecko fields to the historical screen', () => {
  it('POOL-01 selects an active representative pool without substituting a dust pool', () => {
    const idle = responseRow(1, 1, 100000, 1, false);
    const dust = responseRow(1, 2, 4999);
    const eligible = responseRow(1, 3, 5000);
    expect(mainPool(normalizeList({ data: [dust, idle, eligible] }))).toMatchObject({
      mint: mint(1), pool: pool(3), metrics: { reserveUsd: 5000, trades: { h24: 1000 }, wallets: { h24: 1500 } },
    });
    expect(mainPool(normalizeList({ data: [dust, idle] }))?.pool).toBe(pool(1));
  });

  it('EXIT-01 renders the reference position and larger holder against the same reserve', () => {
    const [token] = observations([responseRow(1, 1, 50000)]);
    const estimate = exitEstimate({
      top: [{ value: 20000, percentage: null, label: null }],
      top10Percent: null, marketCapUsd: null, fdvUsd: null,
    }, token.metrics.reserveUsd, 'test');
    const visual = tokenRead({
      token, exit: estimate, lastMove: null, asOf: now.asOf.toISOString(),
    }).visual.exit!;
    expect(visual).toMatchObject({ share: 0.4, level: 'Low', probe: { usd: 1000, share: 0.02, level: 'High' } });
    const html = render(<ExitPositionScale exit={visual} reserve={estimate.reserveUsd}
      holderUsd={estimate.holderValueUsd} bands={estimate.positionBands} />);
    expect(html).toMatch(/Example sale.*\$1,000.*Exit High.*2%.*Estimated holder sale.*\$20,000.*Exit Low.*40%/);
  });

  it('HIST-03 keeps unread mints out of the outcome bar and its faded denominator', () => {
    const earlier = observations([1, 2, 3, 4].map((index) => responseRow(index, index, 40000)));
    const current = observations([4, 3, 2, 1].map((index) => responseRow(index, index, 50000)));
    const flows = flowsOf(current, { asOf: then.asOf, rows: earlier }, now.asOf);
    const track = flowTrack({ asOf: now.asOf, rows: current, flows }, {
      asOf: new Date('2026-12-16T00:00:00Z'),
      rows: [{ mint: mint(3), state: 'Unknown' }, { mint: mint(1), state: 'Zombie' }, { mint: mint(2), state: 'Alive' }],
    });
    expect(track.hours).toBe(12);
    expect(track.rows[0]).toEqual({ level: 'Inflow', n: 4, faded: 1, active: 1, unread: 2, to: { Zombie: 1, Alive: 1 } });
    const html = render(<FlowTrackBars track={track} />);
    expect(html).toContain('1 of 2 faded · 2 unread');
    expect(html.match(/width:50%/g)).toHaveLength(2);
  });

  it('LIQ-01/02/03 and WALLET-02 preserve identity and evidence from HTTP to React', async () => {
    const current = observations([
      responseRow(2, 2, 150000), responseRow(3, 4, 300000),
      responseRow(1, 1, 40000, 4), responseRow(4, 5, 25000),
    ]);
    const earlier = observations([
      responseRow(4, 5, 50000), responseRow(1, 1, 20000),
      responseRow(3, 3, 10000), responseRow(2, 2, 100000),
    ]);
    store.snapshotHistory.mockImplementation(async (id: number) => id === now.id ? [now] : []);
    store.snapshotNear.mockImplementation(async (target: Date) => target.getTime() === +then.asOf ? then : null);
    store.rowsOf.mockImplementation(async (id: number) => id === now.id ? current : id === then.id ? earlier : []);

    const [mapResponse, indexResponse, fullResponse] = await Promise.all([
      app.request('/api/liquidity?snapshot=42'), app.request('/api/tokens?snapshot=42&view=lite'),
      app.request('/api/tokens?snapshot=42'),
    ]);
    expect(mapResponse.status).toBe(200);
    expect(indexResponse.status).toBe(200);
    const map: LiquidityMap = await mapResponse.json();
    const index: TokenIndex = await indexResponse.json();
    expect(map).toMatchObject({
      snapshotId: 42, meta: { asOf: now.asOf.toISOString() }, read: 3,
      counts: { Inflow: 2, Steady: 0, Outflow: 1, Unknown: 1 },
      leaders: { added: { mint: mint(2) }, lost: { mint: mint(4) } },
      hot: { count: 2, read: 2 },
    });
    expect(map.inflow.map((row) => row.mint)).toEqual([mint(1), mint(2)]);
    const [priceLed] = map.inflow;
    expect(priceLed).toMatchObject({
      mint: mint(1), pool: pool(1), state: 'Zombie', wallets24h: 1500,
      flow: { level: 'Inflow', from: then.asOf.toISOString(), hours: 6, reserveBefore: 20000, reserveNow: 40000, change: 1, price: 1, depth: 0, lp: null },
    });
    expect(map.removed.map((row) => row.mint)).toEqual([mint(4)]);
    expect(map.hot.rows.find((row) => row.mint === mint(1))).toMatchObject({ state: 'Zombie', flow: priceLed.flow });
    expect(index.tokens.find((row) => row.mint === mint(1))).toMatchObject({ pool: pool(1), state: 'Zombie', liquidity: priceLed.flow });
    const switched = index.tokens.find((row) => row.mint === mint(3))!;
    expect(switched.liquidity).toMatchObject({ level: 'Unknown', reserveNow: 300000, reserveBefore: null, change: null, depth: null });

    const share = marketTopicModel(map, 'leaders')!;
    expect(share.card.asOf).toBe(now.asOf.toISOString());
    expect(share.card.columns.slice(1).map((column) => 'bars' in column ? column.bars.map((bar) => bar.value) : null))
      .toEqual([[100000, 150000], [50000, 25000]]);
    const link = 'https://example.com/api/share/market/leaders?snapshot=42';
    const draft = attributedPost(share.post, link);
    expect(draft).toContain('CoinGecko');
    expect(draft).toContain('+$50K');
    expect(draft).toContain('−$25K');
    expect(draft).toContain('2026-12-15 12:00 UTC');
    expect(draft).toContain(link);
    expect(xLength(draft)).toBeLessThanOrEqual(xLimit);

    const hot = render(<HotPanel data={map} />);
    expect(hot).toContain('2 of 2 backed pools');
    expect(hot).toContain('Zombie');
    expect(hot).toContain('Reserve 6h');
    expect(hot).toContain('href="/screener?flow=Inflow&amp;sort=flow&amp;snapshot=42"');
    expect(hot).toContain(`href="/autopsy/${mint(1)}?snapshot=42#liquidity-pulse"`);
    const liquidity = render(<LiquidityMapPanel data={map} />);
    expect(liquidity).toContain('of 3 classified tokens read twice');
    expect(liquidity).toContain('$20K → $40K');
    expect(liquidity).toContain(`href="/autopsy/${mint(1)}?snapshot=42"`);
    expect(liquidity).toContain(`href="https://www.geckoterminal.com/solana/pools/${pool(1)}"`);
    expect(liquidity).not.toContain(`/autopsy/${mint(3)}`);
    expect(fullResponse.status).toBe(200);
    const client = new QueryClient();
    client.setQueryData(['liquidity', '42'], map);
    const rail = render(<InsightRail />, client, '/pulse?snapshot=42');
    expect(rail).toContain(`href="/autopsy/${mint(2)}?snapshot=42#liquidity-pulse"`);
    expect(rail).toContain(`href="/autopsy/${mint(4)}?snapshot=42#liquidity-pulse"`);
    expect(rail).toContain('href="/pulse?snapshot=42#hot"');
    expect(rail).toContain('href="/screener?flow=Outflow&amp;sort=outflow&amp;snapshot=42"');
    client.setQueryData(['liquidity', 'fallback'], map);
    const liveRail = render(<InsightRail />, client, '/pulse');
    expect(liveRail).toContain('12:00 UTC');
    expect(liveRail).toContain('href="/screener?flow=Outflow&amp;sort=outflow&amp;snapshot=42"');
    expect(liveRail).toContain('href="/survival?snapshot=42#liquidity-pools"');
    client.setQueryData(['tokens', undefined, undefined, undefined], await fullResponse.json());
    saved.mints = [mint(2), mint(1), mint(9)];
    const watchlist = render(<Watchlist />, client);
    expect(watchlist).toContain('2 of 3 watched tokens in the snapshot · 1 flagged');
    expect(watchlist).toContain('1 watched token is not in the latest snapshot');
    expect(watchlist.indexOf(`href="/autopsy/${mint(1)}"`)).toBeLessThan(watchlist.indexOf(`href="/autopsy/${mint(2)}"`));
    expect(watchlist).not.toContain(`href="/autopsy/${mint(4)}"`);
    expect(watchlist.match(/aria-label="Flagged"/g)).toHaveLength(1);

    const unknown = render(<FlowDetail flow={switched.liquidity!} />);
    expect(unknown).toContain('No reading of the same pool about 6h earlier');
    expect(unknown).not.toMatch(/Price part|Depth part|>Then<|>Now</);
  });
});


describe('COHORT-01 launch survival', () => {
  const day = 86400000;
  const cohort = [
    { state: 'Declining', days: 7, dex: 'pumpswap', launchpad: 'Pump.fun' },
    { state: 'Zombie', days: 8, dex: 'raydium', launchpad: 'Pump.fun' },
    { state: 'Golden', days: 7 - 1 / day, dex: 'pumpswap', launchpad: 'Pump.fun' },
    { state: 'Dormant', days: 30, dex: 'pumpswap', launchpad: 'Other' },
    { state: 'Unknown', days: 30, dex: 'pumpswap', launchpad: 'Pump.fun' },
    { state: 'Alive', days: 30, dex: 'pumpswap', launchpad: 'Pump.fun', trendingOnly: true },
  ].map(({ days, trendingOnly, ...patch }, index): TokenRow => ({
    ...observations([responseRow(index + 1, index + 1, 50000)])[0], ...patch,
    state: patch.state as TokenRow['state'],
    poolCreatedAt: new Date(+now.asOf - days * day).toISOString(),
    sources: trendingOnly ? ['trending'] : ['new'],
  }));

  async function study(filter = {}) {
    store.snapshotNear.mockResolvedValue(null);
    store.rowsOf.mockResolvedValue(cohort);
    return survival(filter);
  }

  it('COHORT-01 excludes Unknown and trending-only mints from launch outcomes', async () => {
    const result = await study();
    expect(result.insight).toMatchObject({ launches: 4, aliveShare: 0.5, zombieShare: 0.25, dormantShare: 0.25 });
  });

  it('COHORT-01 includes exact ages, excludes younger launches and preserves thin-sample counts', async () => {
    const result = await study({ launchpad: 'Pump.fun' });
    expect(result.ages).toEqual([
      { days: 1, n: 3, active: 2, enough: false },
      { days: 7, n: 2, active: 1, enough: false },
      { days: 30, n: 0, active: 0, enough: false },
    ]);
    expect(result.curves[0].points.find(({ day }) => day === 'D7+')).toEqual({ day: 'D7+', share: null });
  });

  it('COHORT-01 keeps a launch with unknown age out of age-band denominators', async () => {
    store.snapshotNear.mockResolvedValue(null);
    store.rowsOf.mockResolvedValue([...cohort, { ...cohort[0], mint: mint(9), poolCreatedAt: null }]);
    const result = await survival({ launchpad: 'Pump.fun' });
    expect(result.ages.find(({ days }) => days === 7)).toMatchObject({ n: 2, active: 1 });
  });

  it('COHORT-01 intersects DEX and launchpad filters without conflating the two dimensions', async () => {
    expect((await study({ dex: 'PumpSwap' })).insight.launches).toBe(3);
    expect((await study({ launchpad: 'Pump.fun' })).insight.launches).toBe(3);
    expect((await study({ dex: 'PumpSwap', launchpad: 'Pump.fun' })).insight).toMatchObject({ launches: 2, aliveShare: 1 });
    expect((await study({ dex: 'Raydium', launchpad: 'Other' })).insight).toMatchObject({ launches: 0, aliveShare: null });
  });
});

describe('COHORT-02 edition arithmetic', () => {
  const dayAgo = { id: 40, asOf: new Date('2026-12-14T12:00:00Z') };
  const fixture = observations([1, 2, 3, 4, 5, 6].map((index) => responseRow(index, index, index * 10000)))
    .map((row, index): TokenRow => ({
      ...row, trendingRank: index < 4 ? index + 1 : null, sources: index < 4 ? ['trending'] : ['new'],
      state: (['Zombie', 'Alive', 'Unknown', 'Alive', 'Zombie', 'Dormant'] as const)[index],
      poolCreatedAt: '2026-12-14T00:00:00Z',
    }));

  function report(previous: TokenRow[] | null, current = fixture) {
    store.snapshotNear.mockImplementation(async (target: Date) => previous && +target === +dayAgo.asOf ? dayAgo : null);
    store.rowsOf.mockImplementation(async (id: number) => id === now.id ? current : previous ?? []);
    return buildReport();
  }

  it('COHORT-02 uses all trending observations including Unknown in the Zombie denominator', async () => {
    const edition = (await report(null))!;
    expect(plain(edition.highlight)).toBe('25% of Trending Pools');
    expect(plain(edition.evidence.find(({ label }) => label === 'Zombie share:')!.text)).toMatch(/1 of 4/);
    expect(edition.kpis.find(({ label }) => label === 'Trending Liquidity')).toMatchObject({ value: 100000, change: null });
  });

  it('COHORT-02 keeps a large non-trending listing out of edition liquidity and Zombie evidence', async () => {
    const outsider: TokenRow = { ...fixture[4], metrics: { ...fixture[4].metrics, reserveUsd: 1e9 } };
    const edition = (await report(null, [...fixture.slice(0, 4), outsider]))!;
    expect(plain(edition.evidence.find(({ label }) => label === 'Zombie share:')!.text)).toMatch(/1 of 4/);
    expect(edition.kpis.find(({ label }) => label === 'Trending Liquidity')?.value).toBe(100000);
  });

  it('COHORT-02 compares observed shares in percentage points across different trending sample sizes', async () => {
    const edition = (await report(fixture.slice(0, 2)))!;
    expect(plain(edition.evidence.find(({ label }) => label === 'Zombie share:')!.text)).toMatch(/−25(?:\.0)? pp/);
    expect(edition.kpis.find(({ label }) => label === 'Trending Liquidity')!.change).toBeCloseTo(7 / 3);
    expect(edition.asOf).toBe(now.asOf.toISOString());
  });

  it('COHORT-02 applies the day-one sample floor and skips editions with no trending observations', async () => {
    const thin = (await report(null))!;
    const extra = { ...fixture[5], mint: mint(9), state: 'Zombie' as const };
    const enough = (await report(null, [...fixture, extra]))!;
    const d1 = (edition: typeof thin) => edition.kpis.find(({ label }) => label === 'Day-old launches trading')!.value;
    expect(d1(thin)).toBeNull();
    expect(d1(enough)).toBeCloseTo(2 / 3);
    expect(await report(null, fixture.slice(4))).toBeNull();
  });

  it('COHORT-02 exports the edition scope, original observation time and attribution', async () => {
    const edition = (await report(fixture.slice(0, 2)))!;
    const link = `https://tokenpulse.example/research/${edition.id}`;
    const brief = researchBrief(edition, link);
    expect(brief).toMatch(/Zombie share:.*1 of 4.*−25(?:\.0)? pp/);
    expect(brief).toContain(`Snapshot 2026-12-15 12:00 UTC · Data: CoinGecko API onchain, Solana · Token Pulse edition: ${link}`);
    const draft = researchPost(edition, link);
    expect(draft).toContain('CoinGecko');
    expect(draft).toContain(link);
    expect(xLength(draft)).toBeLessThanOrEqual(xLimit);
  });
});

describe('Adversarial CoinGecko pool responses', () => {
  it('POOL-01 takes activity and reserve from one pool even when an idle pool reports more volume', () => {
    const idle = responseRow(1, 1, 100000, 1, false);
    const active = responseRow(1, 2, 50000);
    idle.attributes.volume_usd.h24 = '9000000';
    active.attributes.volume_usd.h24 = '12345';
    for (const data of [[idle, active], [active, idle]]) {
      expect(mainPool(normalizeList({ data }))).toMatchObject({
        pool: pool(2), metrics: { reserveUsd: 50000, volume: { h24: 12345 }, trades: { h24: 1000 } },
      });
    }
  });

  it('POOL-01 treats omitted swap counts as unread activity even with reported wallets and volume', () => {
    const large = responseRow(1, 1, 100000);
    const small = responseRow(1, 2, 50000);
    const { buyers, sellers, unique_traders } = large.attributes.transactions.h24;
    const [unread, active] = normalizeList({
      data: [{ ...large, attributes: { ...large.attributes, transactions: { h24: { buyers, sellers, unique_traders } } } }, small],
    });
    expect(unread.metrics).toMatchObject({ trades: { h24: null }, wallets: { h24: 1500 } });
    expect(mainPool([unread, active])?.pool).toBe(pool(2));
  });

  it('LIQ-01 leaves a mint unread when the same pool address appears under a different mint', () => {
    const earlier = observations([responseRow(1, 1, 40000)]);
    const current = observations([responseRow(2, 1, 60000)]);
    const flows = flowsOf(current, { asOf: then.asOf, rows: earlier }, now.asOf);
    expect(flows.get(mint(2))).toMatchObject({ level: 'Unknown', reserveBefore: null, reserveNow: 60000, change: null });
  });

  it('LIQ-01 uses the earlier reserve as the base even when the same dollars return', () => {
    const base = observations([responseRow(1, 1, 100000)]);
    const lower = observations([responseRow(1, 1, 50000)]);
    const later = new Date(+now.asOf + (+now.asOf - +then.asOf));
    expect(flowsOf(lower, { asOf: then.asOf, rows: base }, now.asOf).get(mint(1))).toMatchObject({
      level: 'Outflow', reserveBefore: 100000, reserveNow: 50000, change: -0.5,
    });
    expect(flowsOf(base, { asOf: now.asOf, rows: lower }, later).get(mint(1))).toMatchObject({
      level: 'Inflow', reserveBefore: 50000, reserveNow: 100000, change: 1,
    });
  });

  it('LIQ-02 preserves a measured Outflow when CoinGecko omits the price needed to infer LP change', () => {
    const [earlier] = observations([responseRow(1, 1, 100000)]);
    const missingPrice = responseRow(1, 1, 60000);
    missingPrice.attributes.base_token_price_usd = '';
    const current = observations([missingPrice]);
    const flow = flowsOf(current, { asOf: then.asOf, rows: [earlier] }, now.asOf).get(mint(1))!;
    expect(flow).toMatchObject({ level: 'Outflow', change: -0.4, price: null, depth: null, lp: null });
    const html = render(<FlowDetail flow={flow} />);
    expect(html).not.toMatch(/Price part|Depth part/);
  });

  it('LIQ-02 detects price-masked depth loss in a pool with flat reported reserve', () => {
    const earlier = observations([responseRow(1, 1, 80000, 1)]);
    const current = observations([responseRow(1, 1, 80000, 4)]);
    const flow = flowsOf(current, { asOf: then.asOf, rows: earlier }, now.asOf).get(mint(1));
    expect(flow).toMatchObject({ level: 'Steady', change: 0, price: 1, depth: -0.5, lp: 'removed' });
  });

  it('LIQ-03 excludes high activity from heat coverage when rising price masks depth loss', async () => {
    const earlier = observations([responseRow(1, 1, 80000), responseRow(2, 2, 80000)]);
    const current = observations([responseRow(1, 1, 100000, 4), responseRow(2, 2, 100000)]);
    const flows = flowsOf(current, { asOf: then.asOf, rows: earlier }, now.asOf);
    expect(flows.get(mint(1))).toMatchObject({ level: 'Inflow', lp: 'removed', depth: -0.375 });
    expect(flows.get(mint(2))).toMatchObject({ level: 'Inflow', lp: 'added', depth: 0.25 });
    store.snapshotHistory.mockResolvedValue([now]);
    store.snapshotNear.mockImplementation(async (target: Date) => +target === +then.asOf ? then : null);
    store.rowsOf.mockImplementation(async (id: number) => id === now.id ? current : earlier);
    store.dataVersion.mockResolvedValueOnce('math-spec-masked-depth');
    const response = await app.request('/api/liquidity?snapshot=42');
    expect(response.status).toBe(200);
    const map: LiquidityMap = await response.json();
    expect(map.hot).toMatchObject({ read: 1, count: 1 });
    expect(map.hot.rows.map(({ mint }) => mint)).toEqual([mint(2)]);
  });

  it('STATE-02 distinguishes omitted transaction counts from explicitly zero swaps', () => {
    const idle = responseRow(1, 1, 100000, 1, false);
    const omitted = { ...idle, attributes: { ...idle.attributes, transactions: {} } };
    const [unread, dormant] = normalizeList({ data: [omitted, idle] });
    const state = ({ metrics, poolCreatedAt }: typeof unread) => classify(metrics, null, poolCreatedAt, +now.asOf, 'test');
    expect(state(unread)).toMatchObject({ state: 'Unknown', code: 'STATE_UNKNOWN_NO_DATA' });
    expect(state(dormant)).toMatchObject({ state: 'Dormant', code: 'STATE_DORMANT' });
  });

  it('STATE-01 counts concentration in the trade audit without changing the snapshot score', () => {
    const [row] = normalizeList({ data: [responseRow(1, 1, 100000)] });
    const stored = classify(row.metrics, null, row.poolCreatedAt, +now.asOf, 'test');
    const trades = [600, 300, 50, 20, 10, 10, 10].map((usd, index) => ({
      usd, wallet: index < 2 ? 'same-sender' : `sender-${index}`,
      at: now.asOf.toISOString(), kind: 'buy' as const, tx: `swap-${index}`,
    }));
    const audit = zombieSignals(row.metrics, trades, poolAge(row.poolCreatedAt, +now.asOf));
    expect(stored).toMatchObject({ score: 0, state: 'Alive' });
    expect(stored.signals.find(({ key }) => key === 'concentration')).toMatchObject({ value: null, hit: false });
    expect(audit.filter(({ hit }) => hit)).toEqual([expect.objectContaining({ key: 'concentration', value: 0.99 })]);
    expect(scoreOf(audit)).toBe(1);
  });

  it('EXIT-01 leaves holder capacity unread when only the position is known', () => {
    const estimate = exitEstimate({
      top: [{ value: 30000, percentage: null, label: null }],
      top10Percent: null, marketCapUsd: null, fdvUsd: null,
    }, 0, 'test');
    expect(estimate).toMatchObject({ holderValueUsd: 30000, level: 'Unknown', shareOfReserve: null, positionBands: null });
  });
});
