import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import { limits } from '../server/security.ts';

const refusal = () => Response.json({ status: { error_code: 10002, error_message: 'API Key Missing' } }, { status: 401 });
const trending = '/onchain/networks/solana/trending_pools';
let hosts: string[];
/** Answers like CoinGecko: `refuse` lists hosts that do not accept the key. */
function transport(refuse: string[], left: number | null = 400000) {
  hosts = [];
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
    const url = new URL(input instanceof Request ? input.url : input);
    hosts.push(url.host + (url.pathname.endsWith('/key') ? '/key' : ''));
    if (refuse.includes(url.host)) return refusal();
    return Response.json(url.pathname.endsWith('/key') ? { current_remaining_monthly_calls: left } : { data: [] });
  }));
}

describe('CoinGecko access', () => {
  beforeEach(() => { vi.resetModules(); vi.spyOn(console, 'warn').mockImplementation(() => undefined); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  const load = () => import('../server/coingecko.ts');

  it('moves a snapshot to the free key when CoinGecko refuses the Analyst key', async () => {
    vi.stubEnv('COINGECKO_API', 'ended');
    vi.stubEnv('COINGECKO_DEMO_API', 'free');
    transport(['pro-api.coingecko.com']);
    const { access, cg, sourceMode, trackCoinGeckoRequests } = await load();
    await trackCoinGeckoRequests(async () => {
      await expect(cg(trending)).resolves.toEqual({ data: [] });
      expect(access()).toBe('demo');
      expect(sourceMode()).toBe('public');
      // The Analyst endpoints are refused before transport.
      await expect(cg('/onchain/pools/megafilter', { networks: 'solana' })).rejects.toMatchObject({ status: 403 });
    });
    expect(hosts).toEqual(['pro-api.coingecko.com', 'api.coingecko.com']);
  });

  it('never spends the free key on a visitor', async () => {
    vi.stubEnv('COINGECKO_API', '');
    vi.stubEnv('COINGECKO_DEMO_API', 'free');
    transport([]);
    const { cg } = await load();
    await cg(trending);
    expect(hosts).toEqual(['api.geckoterminal.com']);
  });

  it('pauses visitors, not snapshots, while only the credits for collection are left', async () => {
    vi.stubEnv('COINGECKO_API', 'analyst');
    transport([], limits.creditsForCollection - 1);
    const { cg, creditsPaused, trackCoinGeckoRequests } = await load();
    await expect(cg(trending)).rejects.toMatchObject({ status: 503, message: creditsPaused });
    expect(hosts).toEqual(['pro-api.coingecko.com/key']);
    await expect(trackCoinGeckoRequests(() => cg(trending))).resolves.toEqual({ data: [] });
  });

  it('lets visitors read when CoinGecko does not report the credits', async () => {
    vi.stubEnv('COINGECKO_API', 'analyst');
    transport([], null);
    const { cg } = await load();
    await expect(cg(trending)).resolves.toEqual({ data: [] });
  });
});

describe('monthly budget', () => {
  const workflow = readFileSync('.github/workflows/snapshot.yml', 'utf8');
  const { everyMinutes, trendingPages, samplePages, analyst, demo } = m.collection;
  const snapshots = Math.ceil(31 * 24 * 60 / everyMinutes);
  const cost = (plan: typeof analyst | typeof demo) => trendingPages + plan.newPages + Math.ceil(plan.known / plan.batch) + plan.info;

  it('starts a hosted snapshot no more often than the methodology says', () => {
    expect(workflow).toContain(`-lt $(( ${everyMinutes} * 60 ))`);
    expect(snapshots).toBe(149);
  });

  it('fits the free Demo plan with 40% to spare', () => {
    expect(cost(demo)).toBe(40);
    expect(snapshots * cost(demo)).toBeLessThanOrEqual(6000);
    expect(demo.batch).toBeLessThanOrEqual(30);
  });

  it('keeps enough Analyst credits for the dearest month of collection', () => {
    const dearest = cost(analyst) + samplePages + m.golden.candidates + m.golden.pagesTotal;
    expect(dearest).toBe(281);
    // Haircut shares the account with a ceiling of 60,000.
    expect(limits.creditsForCollection).toBeGreaterThanOrEqual(snapshots * dearest + 60000);
  });
});
