import { getCoinGecko, number, solana } from '../coingecko.js';

export async function activity(owner) {
  const [pnl, trades] = await Promise.allSettled([
    getCoinGecko('/onchain/wallets/' + owner + '/pnl', { networks: 'solana' }),
    getCoinGecko(solana + '/wallets/' + owner + '/trades'),
  ]);
  const stats = pnl.value?.data?.attributes;
  const network = stats?.networks?.find((row) => row.network === 'solana');
  return {
    pnl: network ? { realized: number(network.realized_pnl_usd), unrealized: number(network.unrealized_pnl_usd) } : null,
    trades: trades.value?.data?.slice(0, 20).map(({ attributes }) => ({
      time: attributes.block_timestamp, hash: attributes.tx_hash, side: attributes.kind,
      value: attributes.volume_in_usd,
    })) ?? null,
  };
}
