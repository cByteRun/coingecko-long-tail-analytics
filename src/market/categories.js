import { cached } from '../cache.js';
import { getCoinGecko, number, observed } from '../coingecko.js';
import { sum } from '../intelligence/metrics.js';

export const taxonomy = [
  ['AI', 'artificial-intelligence'], ['Memes', 'meme-token'], ['DePIN', 'depin'],
  ['RWA', 'real-world-assets-rwa'], ['DeFi', 'decentralized-finance-defi'], ['Stablecoins', 'stablecoins'],
];

const catalogTtl = 12 * 60 * 60000;
const categoryCatalog = () => cached('solana-category-catalog',
  () => getCoinGecko('/coins/categories/list'), catalogTtl);

export const solanaTokenMints = () => cached('solana-token-mints', async () => {
  const coins = await getCoinGecko('/coins/list', { include_platform: true });
  return new Map(coins.filter((coin) => coin.platforms?.solana).map((coin) => [coin.id, coin.platforms.solana]));
}, catalogTtl);

export const categoryIndex = () => cached('solana-sector-index', async () => {
  const [categories, mints] = await Promise.all([categoryCatalog(), solanaTokenMints()]);
  const results = await Promise.all(taxonomy.map(async ([sector, category]) => {
    if (!categories.some((item) => item.category_id === category)) return [];
    const tokens = await getCoinGecko('/coins/markets', { vs_currency: 'usd', category, per_page: 250, page: 1 });
    return tokens.filter((token) => mints.has(token.id)).map((token) => ({ ...token, sector, mint: mints.get(token.id) }));
  }));
  const index = { So11111111111111111111111111111111111111112: 'Solana' };
  const used = new Set();
  const context = {};
  for (const assets of results) {
    const tracked = assets.filter(({ mint }) => {
      if (used.has(mint)) return false;
      used.add(mint);
      return true;
    });
    if (!tracked.length) continue;
    const sector = tracked[0].sector;
    for (const asset of tracked) index[asset.mint] ??= sector;
    const caps = tracked.map((asset) => number(asset.market_cap)).filter(Number.isFinite);
    const moves = tracked.map((asset) => number(asset.price_change_percentage_24h)).filter(Number.isFinite);
    context[sector] = {
      marketCap: sum(caps), capCount: caps.length, assetCount: tracked.length, moveCount: moves.length,
      up: moves.filter((move) => move > 0).length, down: moves.filter((move) => move < 0).length,
    };
  }
  return { index, context, asOf: observed() };
}, 15 * 60000);
