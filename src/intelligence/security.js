import { cached } from '../cache.js';
import { getCoinGecko, number, observed, solana } from '../coingecko.js';
import { sum, spread } from './metrics.js';
import { holderData } from './holders.js';
import { traderData } from './traders.js';

export async function inspectToken(mint) {
  const root = solana + '/tokens/' + mint;
  const [metadata, market, holders, activity] = await Promise.all([
    cached('info:' + mint, () => getCoinGecko(root + '/info'), 300000).catch(() => null),
    cached('token:' + mint, () => getCoinGecko(root), 120000).catch(() => null),
    holderData(mint), traderData(mint),
  ]);
  const info = metadata?.data?.attributes;
  const stats = market?.data?.attributes;
  const shares = holders.holders?.map((row) => row.share) ?? [];
  return {
    mint, asOf: observed(), name: info?.name ?? stats?.name ?? null, symbol: info?.symbol ?? stats?.symbol ?? null,
    mintAuthority: info?.mint_authority ?? null, freezeAuthority: info?.freeze_authority ?? null,
    price: number(stats?.price_usd), reserve: number(stats?.total_reserve_in_usd),
    concentration: sum(shares), coverage: shares.filter(Number.isFinite).length, ...holders, ...activity,
  };
}

export async function priceReference(pool) {
  if (!pool.mint) return { price: null, deviation: null, updatedAt: null };
  const hit = await cached('price:' + pool.mint, () => getCoinGecko('/simple/token_price/solana', {
    contract_addresses: pool.mint, vs_currencies: 'usd', include_last_updated_at: true,
  })).catch(() => null);
  const entry = hit?.[pool.mint] ?? hit?.[pool.mint.toLowerCase()];
  const price = number(entry?.usd);
  const updatedAt = number(entry?.last_updated_at);
  const fresh = updatedAt > 0 && Math.abs(Date.now() - updatedAt * 1000) < 15 * 60000;
  return { price, deviation: fresh ? spread(pool.baseTokenPriceUsd, price) : null, updatedAt };
}
