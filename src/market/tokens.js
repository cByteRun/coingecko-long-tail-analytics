import { getCoinGecko, number, observed } from '../coingecko.js';
import { solanaTokenMints } from './categories.js';

// Fixed editorial coverage. These groups describe the token basket only.
const groups = {
  Solana: ['solana'],
  DEX: ['jupiter-exchange-solana', 'raydium', 'orca', 'meteora'],
  Memes: ['bonk', 'dogwifcoin', 'pudgy-penguins', 'popcat'],
  DePIN: ['render-token', 'helium'],
  Oracles: ['pyth-network'],
  Staking: ['jito-governance-token', 'marinade'],
  Lending: ['kamino'],
  Derivatives: ['drift-protocol'],
};
const groupOf = new Map(Object.entries(groups).flatMap(([group, ids]) => ids.map((id) => [id, group])));

export function readTokenMarkets(feed) {
  if (!feed) return null;
  // Older snapshots used the same curated Solana IDs but omitted the mint.
  return { ...feed, tokens: feed.tokens.filter((coin) =>
    groupOf.has(coin.id) && (coin.id === 'solana' || !Object.hasOwn(coin, 'mint') || Boolean(coin.mint))) };
}

export async function tokenMarkets() {
  const mints = await solanaTokenMints();
  const eligibleIds = new Set([...groupOf.keys()].filter((id) => id === 'solana' || mints.has(id)));
  const data = await getCoinGecko('/coins/markets', {
    ids: [...eligibleIds].join(','), vs_currency: 'usd', order: 'market_cap_desc', sparkline: true,
  });
  return { observedAt: observed(), tokens: data.filter((coin) => eligibleIds.has(coin.id)).map((coin) => ({
    id: coin.id, symbol: coin.symbol.toUpperCase(), name: coin.name, group: groupOf.get(coin.id),
    mint: mints.get(coin.id) ?? null, price: number(coin.current_price),
    low: number(coin.low_24h), high: number(coin.high_24h), change: number(coin.price_change_percentage_24h),
    volume: number(coin.total_volume), cap: number(coin.market_cap), updatedAt: coin.last_updated,
    prices: (coin.sparkline_in_7d?.price ?? []).map(number),
  })) };
}
