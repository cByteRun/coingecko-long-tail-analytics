import { cached } from '../cache.js';
import { getCoinGecko, observed, solana } from '../coingecko.js';
import { normalizePools } from './megafilter.js';
export const trendingPools = () => cached('trending', async () => {
  const endpoint = solana + '/trending_pools';
  const { data } = await getCoinGecko(endpoint);
  return { asOf: observed(), pools: normalizePools(data), endpoint };
});
