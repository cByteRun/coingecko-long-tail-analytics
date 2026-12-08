import Coingecko from '@coingecko/coingecko-typescript';
export const solana = '/onchain/networks/solana';
let client;
export async function getCoinGecko(path, query) {
  const key = process.env.COINGECKO_API?.trim();
  if (!key) throw Object.assign(new Error('Set COINGECKO_API in .env.'), { status: 503, code: 'MISSING_COINGECKO_KEY' });
  client ??= new Coingecko({
    proAPIKey: key, environment: 'pro', timeout: 12000, maxRetries: 1,
    fetch: (input, init) => fetch(input, { ...init, redirect: 'error' }),
  });
  return client.get(path, { query });
}
export function number(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
export const mintOf = (id) => id?.startsWith('solana_') ? id.slice(7) : null;
export const observed = () => new Date().toISOString();
