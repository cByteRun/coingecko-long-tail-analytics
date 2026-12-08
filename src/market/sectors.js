import { mintOf } from '../coingecko.js';
export const unclassified = 'Unclassified';
export const sectorOf = (mint, index) => Object.hasOwn(index, mint) ? index[mint] : unclassified;
export const classify = (pool, index) => {
  const mint = pool.mint ?? mintOf(pool.baseTokenId);
  return { ...pool, mint, sector: sectorOf(mint, index) };
};
