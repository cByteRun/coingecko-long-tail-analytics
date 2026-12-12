import Coingecko from '@coingecko/coingecko-typescript';
import { LRUCache } from 'lru-cache';

/** The single entry point to CoinGecko. The browser never calls CoinGecko and the key never leaves the server. */
export const solana = '/onchain/networks/solana';
const publicBase = 'https://api.geckoterminal.com/api/v2';

type Query = Record<string, string | number | boolean | undefined>;

const key = () => process.env.COINGECKO_API?.trim() || '';
export const sourceMode = (): 'pro' | 'public' => (key() ? 'pro' : 'public');

let client: Coingecko | undefined;
const cache = new LRUCache<string, { value: unknown }>({ max: 2000 });
const pending = new Map<string, Promise<unknown>>();

/** Requests run one by one. The public API allows a handful of calls per minute, Analyst allows 500. */
let chain: Promise<unknown> = Promise.resolve();
let last = 0;
const spacing = () => (sourceMode() === 'pro' ? 150 : 2600);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class CoinGeckoError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request(path: string, query: Query): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    const gap = last + spacing() - Date.now();
    if (gap > 0) await wait(gap);
    last = Date.now();
    try {
      if (sourceMode() === 'pro') {
        client ??= new Coingecko({ proAPIKey: key(), environment: 'pro', timeout: 15000, maxRetries: 2 });
        return await client.get(path, { query });
      }
      if (!path.startsWith('/onchain/')) throw new CoinGeckoError(403, 'This endpoint needs COINGECKO_API.');
      const url = new URL(publicBase + path.slice('/onchain'.length));
      for (const [name, value] of Object.entries(query)) if (value !== undefined) url.searchParams.set(name, String(value));
      const response = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
      if (response.status === 429 && attempt < 4) {
        await wait(Number(response.headers.get('retry-after') ?? 0) * 1000 || 15000 * (attempt + 1));
        continue;
      }
      if (!response.ok) throw new CoinGeckoError(response.status, `CoinGecko ${response.status} for ${url.pathname}`);
      return await response.json();
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (status === 429 && attempt < 4) {
        await wait(5000 * (attempt + 1));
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
  const task = (chain = chain.catch(() => undefined).then(() => request(path, query)));
  return task as Promise<T>;
}

/** Cached GET through the shared queue. */
export function cg<T = any>(path: string, query: Query = {}, ttlMs = 10 * 60000): Promise<T> {
  const id = path + '?' + new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)])).toString();
  const hit = cache.get(id);
  if (hit) return Promise.resolve(hit.value as T);
  const running = pending.get(id);
  if (running) return running as Promise<T>;
  const task = (chain = chain.catch(() => undefined).then(() => request(path, query)))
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
