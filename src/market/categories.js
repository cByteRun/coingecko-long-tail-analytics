import { cached } from '../cache.js';
import { getCoinGecko } from '../coingecko.js';

export const taxonomy = [
  ['AI', 'artificial-intelligence'], ['Memes', 'meme-token'], ['DePIN', 'depin'],
  ['RWA', 'real-world-assets-rwa'], ['DeFi', 'decentralized-finance-defi'], ['Stablecoins', 'stablecoins'],
];

export const categoryIndex = () => cached('solana-sector-index', async () => {
  const [categories, coins] = await Promise.all([
    getCoinGecko('/coins/categories/list'), getCoinGecko('/coins/list', { include_platform: true }),
  ]);
  const mints = new Map(coins.filter((coin) => coin.platforms?.solana).map((coin) => [coin.id, coin.platforms.solana]));
  const results = await Promise.all(taxonomy.map(async ([sector, category]) => {
    if (!categories.some((item) => item.category_id === category)) return [];
    const tokens = await getCoinGecko('/coins/markets', { vs_currency: 'usd', category, per_page: 250, page: 1 });
    return tokens.filter((token) => mints.has(token.id)).map((token) => [mints.get(token.id), sector]);
  }));
  const index = { So11111111111111111111111111111111111111112: 'Solana' };
  for (const [mint, sector] of results.flat()) index[mint] ??= sector;
  return index;
}, 12 * 60 * 60000);
