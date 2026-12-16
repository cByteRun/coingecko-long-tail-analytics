import Coingecko from '@coingecko/coingecko-typescript';
import { LRUCache } from 'lru-cache';
import { AsyncLocalStorage } from 'node:async_hooks';

/** The single entry point to CoinGecko. The browser never calls CoinGecko and the key never leaves the server. */
export const solana = '/onchain/networks/solana';
const publicBase = 'https://api.geckoterminal.com/api/v2';
const solanaPath = /^\/onchain\/networks\/solana(?:\/[A-Za-z0-9_,\-]+)+$/;
const walletBalancesPath = /^\/onchain\/wallets\/[1-9A-HJ-NP-Za-km-z]{32,44}\/balances$/;

type Query = Record<string, string | number | boolean | undefined>;

const key = () => process.env.COINGECKO_API?.trim() || '';
export const sourceMode = (): 'pro' | 'public' => (key() ? 'pro' : 'public');

let client: Coingecko | undefined;
const usage = new AsyncLocalStorage<{ requests: number }>();

/** Count outbound attempts, including retries, for the operation that started them. */
export function trackCoinGeckoRequests<T>(run: (counter: { requests: number }) => Promise<T>) {
  const counter = { requests: 0 };
  return usage.run(counter, run, counter);
}

const cache = new LRUCache<string, { value: unknown }>({ max: 2000 });
const pending = new Map<string, Promise<unknown>>();

/** Keep public requests serial; Analyst can overlap four reads while pacing their starts. */
const lanes: Promise<unknown>[] = Array.from({ length: 4 }, () => Promise.resolve());
let nextLane = 0;
let starts = Promise.resolve();
let last = 0;
let pausedUntil = 0;
const spacing = () => (sourceMode() === 'pro' ? 150 : 2600);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function pace() {
  starts = starts.then(async () => {
    let gap = Math.max(last + spacing(), pausedUntil) - Date.now();
    while (gap > 0) {
      await wait(gap);
      gap = Math.max(last + spacing(), pausedUntil) - Date.now();
    }
    last = Date.now();
  });
  return starts;
}

function enqueue(path: string, query: Query) {
  const lane = sourceMode() === 'pro' ? nextLane++ % lanes.length : 0;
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
  if (!scoped && sourceMode() === 'public') {
    throw new CoinGeckoError(403, 'This endpoint needs COINGECKO_API.');
  }
  for (let attempt = 0; ; attempt++) {
    await pace();
    const counter = usage.getStore();
    if (counter) counter.requests++;
    try {
      if (sourceMode() === 'pro') {
        client ??= new Coingecko({ proAPIKey: key(), environment: 'pro', timeout: 15000, maxRetries: 0, fetchOptions: { redirect: 'error' } });
        return await client.get(path, { query });
      }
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
      if (status === 429) {
        pausedUntil = Math.max(pausedUntil, Date.now() + 5000 * (attempt + 1));
        if (attempt < 4) continue;
      }
      if (sourceMode() === 'pro' && attempt < 2 && (error instanceof Coingecko.APIConnectionError || status === 408 || status === 409 || (status !== undefined && status >= 500))) {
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
