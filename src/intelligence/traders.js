import { cached } from '../cache.js';
import { getCoinGecko, observed, solana } from '../coingecko.js';

export function traderData(mint) {
  return cached('traders:' + mint, async () => {
    const path = solana + '/tokens/' + mint;
    const [activity, leaders] = await Promise.allSettled([
      getCoinGecko(path + '/trades'),
      getCoinGecko(path + '/top_traders'),
    ]);
    return {
      asOf: observed(),
      trades: activity.value?.data?.slice(0, 20).map(({ attributes }) => ({
        side: attributes.kind, value: attributes.volume_in_usd, time: attributes.block_timestamp,
      })) ?? null,
      traders: leaders.value?.data?.attributes?.traders?.slice(0, 10).map((row) => ({
        address: row.address ?? row.wallet_address, tradeCount: row.trade_count ?? row.total_trade_count,
      })) ?? null,
    };
  });
}
