import { methodology } from '../../shared/methodology.ts';
import { coingeckoImage } from '../../shared/icons.ts';
import { mintOf, num } from '../coingecko.ts';
import type { Metrics, Sector } from '../../shared/types.ts';

export interface PoolObservation {
  pool: string;
  mint: string;
  symbol: string;
  name: string;
  image: string | null;
  dex: string;
  poolCreatedAt: string | null;
  metrics: Metrics;
}

const dexNames: Record<string, string> = {
  'pump-fun': 'Pump.fun', pumpswap: 'PumpSwap', raydium: 'Raydium', 'raydium-clmm': 'Raydium', 'raydium-cp': 'Raydium',
  'raydium-launchlab': 'LaunchLab', meteora: 'Meteora', 'meteora-damm-v2': 'Meteora', 'meteora-dbc': 'Meteora DBC',
  orca: 'Orca', 'moonshot': 'Moonshot', 'boop-fun': 'Boop', fluxbeam: 'FluxBeam', 'heaven': 'Heaven',
};
export const dexName = (id: string) => dexNames[id] ?? id.split('-').map((part) => part[0]?.toUpperCase() + part.slice(1)).join(' ');

const bondingCurves = ['pump-fun', 'raydium-launchlab', 'meteora-dbc', 'moonshot', 'boop', 'heaven', 'believe'];
export const isBondingCurve = (dex: string) => bondingCurves.some((id) => dex.includes(id));

/** Launchpad from the mint vanity suffix the launchpads assign, then from the bonding-curve DEX. */
export function launchpadOf(mint: string, dex: string): string {
  if (mint.endsWith('pump') || dex === 'pump-fun') return 'Pump.fun';
  if (mint.endsWith('bonk')) return 'LetsBonk';
  if (dex.includes('launchlab')) return 'LaunchLab';
  if (mint.endsWith('BAGS')) return 'Bags';
  if (mint.endsWith('moon') || dex.includes('moonshot')) return 'Moonshot';
  if (mint.endsWith('boop') || dex.includes('boop')) return 'Boop';
  if (dex.includes('meteora-dbc')) return 'Meteora DBC';
  return 'Direct DEX';
}

const sectorRules: [Sector, RegExp][] = [
  ['AI', /\b(ai|artificial|agent|agents)\b/i],
  ['GameFi', /gam(e|ing)|metaverse|play/i],
  ['DeFi', /defi|perpetual|dex|lending|yield|stable|liquid staking|derivative|exchange/i],
  ['Infra', /infra|depin|oracle|layer|bridge|storage|compute|wallet|rpc|zk/i],
  ['Social', /social|creator|community|fan|dao/i],
  ['Meme', /meme|dog|cat|frog|pepe/i],
];
const launchpadCategories = /pump\s?fun|bonk|bags|launchlab|moonshot|boop|believe|heaven/i;

/** Sector from GeckoTerminal token categories. Memecoin launchpad tokens without a sector category count as Meme. */
export function sectorOf(categories: string[], launchpad: string): Sector {
  const text = categories.join(' | ');
  for (const [sector, rule] of sectorRules) if (rule.test(text)) return sector;
  if (categories.some((category) => launchpadCategories.test(category)) || launchpad !== 'Direct DEX') return 'Meme';
  return 'Unclassified';
}

function window<T extends string>(source: Record<string, unknown> | undefined, keys: T[]) {
  return Object.fromEntries(keys.map((key) => [key, num(source?.[key])])) as Record<T, number | null>;
}

export function normalizePool(item: any, included: Map<string, any>): PoolObservation | null {
  const a = item?.attributes;
  const baseId = item?.relationships?.base_token?.data?.id;
  const mint = mintOf(baseId);
  if (!a?.address || !mint) return null;
  const token = included.get(baseId)?.attributes;
  const tx = a.transactions ?? {};
  const change = window(a.price_change_percentage, ['h24', 'h6', 'h1', 'm30', 'm15', 'm5']);
  const price = num(a.base_token_price_usd);
  const back = (pct: number | null) => (price == null || pct == null || pct <= -100 ? null : price / (1 + pct / 100));
  const [pairSymbol] = String(a.name ?? '').split(' / ');
  return {
    pool: a.address,
    mint,
    symbol: token?.symbol ?? pairSymbol ?? mint.slice(0, 4),
    name: token?.name ?? pairSymbol ?? mint.slice(0, 6),
    image: token?.image_url && token.image_url !== 'missing.png' ? coingeckoImage(token.image_url) : null,
    dex: item?.relationships?.dex?.data?.id ?? 'unknown',
    poolCreatedAt: a.pool_created_at ?? null,
    metrics: {
      priceUsd: price,
      pricePath: [back(change.h24), back(change.h6), back(change.h1), back(change.m30), back(change.m15), back(change.m5), price],
      priceChange24h: change.h24,
      marketCapUsd: num(a.market_cap_usd),
      fdvUsd: num(a.fdv_usd),
      reserveUsd: num(a.reserve_in_usd),
      volume: window(a.volume_usd, ['m5', 'h1', 'h6', 'h24']),
      trades: {
        h1: sumOrNull(tx.h1?.buys, tx.h1?.sells), h6: sumOrNull(tx.h6?.buys, tx.h6?.sells), h24: sumOrNull(tx.h24?.buys, tx.h24?.sells),
      },
      buys24h: num(tx.h24?.buys),
      sells24h: num(tx.h24?.sells),
      wallets: { h1: num(tx.h1?.unique_traders), h6: num(tx.h6?.unique_traders), h24: num(tx.h24?.unique_traders) },
      buyers24h: num(tx.h24?.buyers),
      sellers24h: num(tx.h24?.sellers),
    },
  };
}

function sumOrNull(a: unknown, b: unknown) {
  const x = num(a);
  const y = num(b);
  return x == null && y == null ? null : (x ?? 0) + (y ?? 0);
}

/**
 * Main pool: the largest pool that traded in the last 24h, if its reserve is at least `mainPoolActiveShare` of the
 * largest reserve; otherwise the largest reserve. Idle pools can hold a large reserve while trading happens
 * elsewhere, and a dust pool with a few trades must not stand for the token. See docs/CONCEPT.md#lifecycle-states.
 */
export function mainPool<T extends PoolObservation>(pools: T[]): T | undefined {
  const reserve = (pool: PoolObservation) => pool.metrics.reserveUsd ?? 0;
  const largest = pools.reduce<T | undefined>((best, pool) => (!best || reserve(pool) > reserve(best) ? pool : best), undefined);
  if (!largest) return undefined;
  const floor = reserve(largest) * methodology.mainPoolActiveShare;
  const active = pools.filter((pool) => (pool.metrics.trades.h24 ?? 0) > 0 && reserve(pool) >= floor);
  return active.reduce<T | undefined>((best, pool) => (!best || reserve(pool) > reserve(best) ? pool : best), undefined) ?? largest;
}

export function normalizeList(response: any): PoolObservation[] {
  const included = new Map<string, any>((response?.included ?? []).map((item: any) => [item.id, item]));
  return (response?.data ?? []).map((item: any) => normalizePool(item, included)).filter(Boolean) as PoolObservation[];
}
