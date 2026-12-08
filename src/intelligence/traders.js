import { cached } from '../cache.js';
import { getCoinGecko, number, observed, solana } from '../coingecko.js';

export function traderData(mint) {
  return cached('traders:' + mint, async () => {
    const path = solana + '/tokens/' + mint;
    const [activity, leaders] = await Promise.allSettled([
      getCoinGecko(path + '/trades'),
      getCoinGecko(path + '/top_traders'),
    ]);
    return {
      tradesObservedAt: observed(),
      trades: activity.value?.data?.slice(0, 20).map(({ attributes }) => ({
        side: attributes.kind, value: number(attributes.volume_in_usd), time: attributes.block_timestamp,
        hash: attributes.tx_hash, pool: attributes.pool_address,
      })) ?? null,
      traders: leaders.value?.data?.attributes?.traders?.slice(0, 10).map((row) => ({
        address: row.address ?? row.wallet_address, buys: number(row.total_buy_count), sells: number(row.total_sell_count),
        realized: number(row.realized_pnl_usd),
      })) ?? null,
    };
  });
}
