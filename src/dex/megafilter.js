import { cached } from '../cache.js';
import { getCoinGecko, mintOf, number, observed, solana } from '../coingecko.js';

export const selection = Object.freeze({ networks: 'solana', reserve_in_usd_min: 10000, sort: 'h24_volume_usd_desc', page: 1 });
const legacy = { networks: 'solana', pool_created_hour_min: 12, pool_created_hour_max: 72, sort: 'pool_created_at_desc' };
export const megafilter = '/onchain/pools/megafilter';
export function normalizePool({ attributes: a, relationships: r }) {
  const baseTokenId = r?.base_token?.data?.id ?? null;
  return {
    address: a.address, name: a.name ?? a.address, dexId: r?.dex?.data?.id ?? null,
    baseTokenId, quoteTokenId: r?.quote_token?.data?.id ?? null, mint: mintOf(baseTokenId),
    createdAt: a.pool_created_at ?? null, reserveUsd: number(a.reserve_in_usd),
    baseTokenPriceUsd: number(a.base_token_price_usd),
    marketCapUsd: number(a.market_cap_usd), fdvUsd: number(a.fdv_usd),
    volumeUsd: Object.fromEntries(['h1', 'h6', 'h24'].map((window) => [window, number(a.volume_usd?.[window])])),
    priceChangePct: Object.fromEntries(['h1', 'h6', 'h24'].map((window) => [window, number(a.price_change_percentage?.[window])])),
    trades24h: { buys: number(a.transactions?.h24?.buys), sells: number(a.transactions?.h24?.sells) },
  };
}
export const normalizePools = (data) => data.filter(({ attributes }) => attributes?.address).map(normalizePool);

export async function scanPools() {
  const { data } = await getCoinGecko(megafilter, selection);
  return normalizePools(data);
}
export function getSolanaPools(page, minVolume24h) {
  return getCoinGecko(megafilter, {
    ...legacy, page, ...(minVolume24h === undefined ? {} : { h24_volume_usd_min: minVolume24h }),
  }).then(({ data }) => data);
}
export async function cohortPools(addresses) {
  if (!addresses.length) return [];
  const { data } = await getCoinGecko(solana + '/pools/multi/' + addresses.join(','));
  return normalizePools(data);
}
export const poolDetails = (address) => cached('pool:' + address, async () => {
  const { data } = await getCoinGecko(solana + '/pools/' + address);
  return { ...normalizePool(data), observedAt: observed() };
});
