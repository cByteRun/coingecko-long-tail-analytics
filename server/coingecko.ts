import Coingecko from '@coingecko/coingecko-typescript';
import { LRUCache } from 'lru-cache';
import { AsyncLocalStorage } from 'node:async_hooks';
import { limits } from './security.ts';

/** The single entry point to CoinGecko. The browser never calls CoinGecko and the key never leaves the server. */
export const solana = '/onchain/networks/solana';
const publicBase = 'https://api.geckoterminal.com/api/v2';
const solanaPath = /^\/onchain\/networks\/solana(?:\/[A-Za-z0-9_,\-]+)+$/;
const walletBalancesPath = /^\/onchain\/wallets\/[1-9A-HJ-NP-Za-km-z]{32,44}\/balances$/;

type Query = Record<string, string | number | boolean | undefined>;

const usage = new AsyncLocalStorage<{ requests: number }>();

/**
 * How a request reaches CoinGecko, docs/ARCHITECTURE.md#coingecko-client:
 * `analyst` with COINGECKO_API; `demo` with the free COINGECKO_DEMO_API, for collection only, so visitors cannot spend
 * its 10,000 monthly credits; `keyless` through the public GeckoTerminal API.
 */
export type Access = 'analyst' | 'demo' | 'keyless';
const keyOf = (access: Access) => (access === 'analyst' ? process.env.COINGECKO_API : access === 'demo' ? process.env.COINGECKO_DEMO_API : '')?.trim() || '';
/** A key CoinGecko refused, by the time it is tried again. An ended plan then leaves the app on the next access. */
const refused = new Map<Access, number>();
const usable = (access: Access) => !!keyOf(access) && (refused.get(access) ?? 0) <= Date.now();
export const access = (): Access => (usable('analyst') ? 'analyst' : usage.getStore() && usable('demo') ? 'demo' : 'keyless');
/** `pro` has the Analyst endpoints; Demo and keyless read the same public set. */
export const sourceMode = (): 'pro' | 'public' => (access() === 'analyst' ? 'pro' : 'public');

const clients = new Map<string, Coingecko>();
function clientFor(mode: 'analyst' | 'demo') {
  const key = keyOf(mode);
  const id = `${mode}|${key}`;
  const options = { timeout: 15000, maxRetries: 0, fetchOptions: { redirect: 'error' as const } };
  if (!clients.has(id)) clients.set(id, mode === 'analyst' ? new Coingecko({ ...options, proAPIKey: key, environment: 'pro' }) : new Coingecko({ ...options, demoAPIKey: key, environment: 'demo' }));
  return clients.get(id)!;
}
/** CoinGecko does not accept the key: 401, a key of another plan (10010, 10011), or no answer about the key itself. */
function keyRefused(error: unknown, path: string) {
  if (!(error instanceof Coingecko.APIError)) return false;
  return error.status === 401 || (path === '/key' && error.status === 403) || /"error_code":(10002|10010|10011)\b/.test(JSON.stringify(error.error ?? null));
}

/** Count outbound attempts, including retries, for the operation that started them. */
export function trackCoinGeckoRequests<T>(run: (counter: { requests: number }) => Promise<T>) {
  const counter = { requests: 0 };
  return usage.run(counter, run, counter);
}

const cache = new LRUCache<string, { value: unknown }>({ max: 2000 });
const pending = new Map<string, Promise<unknown>>();

/** Keep keyless requests serial; a key can overlap four reads while pacing their starts. */
const lanes: Promise<unknown>[] = Array.from({ length: 4 }, () => Promise.resolve());
let nextLane = 0;
let starts = Promise.resolve();
let last = 0;
let pausedUntil = 0;
/** Analyst allows 500 requests a minute and Demo 100. Keyless allows about 5 for each address, so a collection waits. */
const spacing = () => ({ analyst: 150, demo: 700, keyless: usage.getStore() ? 12000 : 2600 })[access()];
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function pace() {
  const every = spacing();
  starts = starts.then(async () => {
    let gap = Math.max(last + every, pausedUntil) - Date.now();
    while (gap > 0) {
      await wait(gap);
      gap = Math.max(last + every, pausedUntil) - Date.now();
    }
    last = Date.now();
  });
  return starts;
}

function enqueue(path: string, query: Query) {
  const lane = access() === 'keyless' ? 0 : nextLane++ % lanes.length;
  const params = { ...query };
  const task = lanes[lane].then(() => request(path, params)).catch((error: unknown) => {
    if (error instanceof CoinGeckoError) throw error;
    const status = error instanceof Coingecko.APIError ? error.status : undefined;
    throw new CoinGeckoError(status ?? 502, 'CoinGecko request failed.');
  });
  lanes[lane] = task.catch(() => undefined);
  return task;
}

export class CoinGeckoError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Monthly credits of the account that are left, asked at most every ten minutes. Null when CoinGecko does not say. */
let credits: { at: number; left: Promise<number | null> } | null = null;
function creditsLeft() {
  if (!credits || Date.now() - credits.at > 10 * 60000) {
    credits = { at: Date.now(), left: request('/key', {}).then((value) => num((value as any)?.current_remaining_monthly_calls), () => null) };
  }
  return credits.left;
}
export const creditsPaused = 'Live CoinGecko reads are paused until the monthly quota renews. Stored snapshots still open.';
/**
 * Visitors' reads stop while only the credits kept for collection are left. Asked of the account, because hosted instances
 * share no counter. A collection runs inside `trackCoinGeckoRequests` and is not held here, see server/quota.ts.
 */
async function keepCreditsForCollection() {
  const left = await creditsLeft();
  if (left != null && left < limits.creditsForCollection) throw new CoinGeckoError(503, creditsPaused);
}

async function request(path: string, query: Query): Promise<unknown> {
  const scoped = solanaPath.test(path);
  const filtered = path === '/onchain/pools/megafilter' || walletBalancesPath.test(path);
  if ((!scoped && !filtered && path !== '/key')
    || (filtered && query.networks !== 'solana')
    || Object.entries(query).some(([name, value]) => value !== undefined
      && (!/^[a-z_][a-z_0-9]*$/.test(name)
        || (/^networks?$/.test(name) && (name !== 'networks' || value !== 'solana' || path === '/key'))))) {
    throw new CoinGeckoError(400, 'CoinGecko market requests must be scoped to Solana.');
  }
  if (access() === 'analyst' && path !== '/key' && !usage.getStore()) await keepCreditsForCollection();
  for (let attempt = 0; ; attempt++) {
    // Read again on each attempt: a refused key moves the request to the next access.
    const mode = access();
    if (!scoped && mode !== 'analyst') throw new CoinGeckoError(403, 'This endpoint needs COINGECKO_API.');
    await pace();
    const counter = usage.getStore();
    if (counter) counter.requests++;
    try {
      if (mode !== 'keyless') return await clientFor(mode).get(path, { query });
      const url = new URL(publicBase + path.slice('/onchain'.length));
      for (const [name, value] of Object.entries(query)) if (value !== undefined) url.searchParams.set(name, String(value));
      const response = await fetch(url, { redirect: 'error', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
      if (response.status === 429 && attempt < 4) {
        await wait(Number(response.headers.get('retry-after') ?? 0) * 1000 || 15000 * (attempt + 1));
        continue;
      }
      if (!response.ok) throw new CoinGeckoError(response.status, `CoinGecko ${response.status} for ${url.pathname}`);
      return await response.json();
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (mode !== 'keyless' && keyRefused(error, path)) {
        refused.set(mode, Date.now() + 3600000);
        console.warn(`CoinGecko refused the ${mode} key (${status}). Using the next access for an hour.`);
        continue;
      }
      if (status === 429) {
        pausedUntil = Math.max(pausedUntil, Date.now() + 5000 * (attempt + 1));
        if (attempt < 4) continue;
      }
      if (mode !== 'keyless' && attempt < 2 && (error instanceof Coingecko.APIConnectionError || status === 408 || status === 409 || (status !== undefined && status >= 500))) {
        await wait(500 * 2 ** attempt);
        continue;
      }
      throw error;
    }
  }
}

/**
 * GET through the shared queue without the response cache, for requests whose path carries personal data
 * (a wallet address). The caller decides what, if anything, to keep.
 */
export function cgUncached<T = any>(path: string, query: Query = {}): Promise<T> {
  return enqueue(path, query) as Promise<T>;
}

/** Cached GET through the shared queue. */
export function cg<T = any>(path: string, query: Query = {}, ttlMs = 10 * 60000): Promise<T> {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) if (value !== undefined) params.set(name, String(value));
  params.sort();
  const id = `${sourceMode()}|${path}?${params}`;
  const hit = cache.get(id);
  if (hit) return Promise.resolve(hit.value as T);
  const running = pending.get(id);
  if (running) return running as Promise<T>;
  const task = enqueue(path, query)
    .then((value) => {
      cache.set(id, { value }, { ttl: ttlMs });
      return value as T;
    })
    .finally(() => pending.delete(id));
  pending.set(id, task);
  return task;
}

export function num(value: unknown): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export const mintOf = (id: string | undefined) => (id?.startsWith('solana_') ? id.slice(7) : null);
