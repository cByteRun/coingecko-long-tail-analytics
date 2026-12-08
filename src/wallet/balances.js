import { getCoinGecko, number, observed } from '../coingecko.js';
import { readSolBalance } from '../solana.js';

const solMint = 'So11111111111111111111111111111111111111112';
export async function balances(owner) {
  const { data } = await getCoinGecko('/onchain/wallets/' + owner + '/balances', { networks: 'solana' });
  const info = data.attributes;
  const positions = info.balances.filter((row) => row.network === 'solana').map((row) => ({
    mint: row.token_type === 'native' ? solMint : row.address,
    symbol: row.symbol ?? row.name ?? row.address, name: row.name,
    amount: number(row.balance), price: number(row.price_usd), value: number(row.value_usd),
    priceChange: number(row.h24_price_change_percentage),
  }));
  let rpcFallback = false;
  if (!info.balances.some((row) => row.network === 'solana' && row.token_type === 'native')) {
    const amount = await readSolBalance(owner).catch(() => null);
    if (amount > 0) {
      const quote = await getCoinGecko('/simple/price', { ids: 'solana', vs_currencies: 'usd' }).catch(() => null);
      const price = number(quote?.solana?.usd);
      positions.push({ mint: solMint, symbol: 'SOL', name: 'Solana', amount, price, value: price === null ? null : amount * price });
      rpcFallback = true;
    }
  }
  const network = info.networks?.find((row) => row.network === 'solana');
  return { positions, totalHoldings: network?.holdings ?? null, asOf: network?.last_updated_at ?? observed(), rpcFallback };
}
