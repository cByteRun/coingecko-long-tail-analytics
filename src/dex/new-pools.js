import { cached } from '../cache.js';
import { getCoinGecko, observed, solana } from '../coingecko.js';
import { normalizePools } from './megafilter.js';
export const newPools = () => cached('new-pools', async () => {
  const endpoint = solana + '/new_pools';
  const { data } = await getCoinGecko(endpoint);
  return { asOf: observed(), pools: normalizePools(data), endpoint };
});
