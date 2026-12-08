import { cached } from '../cache.js';
import { getCoinGecko, number, observed, solana } from '../coingecko.js';

export function holderData(mint) {
  return cached('holders:' + mint, async () => {
    const root = solana + '/tokens/' + mint;
    const [distribution, history] = await Promise.allSettled([
      getCoinGecko(root + '/top_holders', { holders: 10 }),
      getCoinGecko(root + '/holders_chart', { days: 30 }),
    ]);
    const holders = distribution.value?.data?.attributes?.holders ?? null;
    return {
      holdersObservedAt: observed(),
      holders: holders?.map((item) => ({ address: item.address, share: number(item.percentage) })) ?? null,
      history: history.value?.data?.attributes?.token_holders_list ?? null,
    };
  }, 300000);
}
