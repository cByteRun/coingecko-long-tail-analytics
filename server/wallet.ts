import { createHash } from 'node:crypto';
import { isAddress } from '@solana/kit';
import { LRUCache } from 'lru-cache';
import { methodology as m, states } from '../shared/methodology.ts';
import type { ExitLevel, Meta, State, TokenRow, WalletCheck, WalletHolding } from '../shared/types.ts';
import { cgUncached, num, sourceMode } from './coingecko.ts';
import { constants } from './copy/narratives.ts';
import { format, say, slot, type Slots } from './copy/render.ts';
import { latestSnapshot, meta, rowsOf } from './store.ts';
import { liveRow, NotFound } from './views/autopsy.ts';

/**
 * Wallet Check: a wallet's Solana holdings, each token's lifecycle state and the position's Exit Capacity.
 * See docs/METHODOLOGY.md#wallet-check. Read-only: an address in, no signature, nothing stored.
 */

/** An address typed or pasted as a link (Solscan, Solana Explorer, SolanaFM, Phantom profile …). Null when none is found. */
export function walletAddress(input: string): string | null {
  const text = input.trim();
  if (isAddress(text)) return text;
  const candidates = text.split(/[/?#&=\s]+/).filter((part) => part.length >= 32 && part.length <= 44);
  return candidates.find((part) => isAddress(part)) ?? null;
}

/** One holding as `onchain/wallets/{address}/balances` lists it. */
export interface Balance {
  address: string;
  token_type: string;
  name: string | null;
  symbol: string | null;
  value_usd: string | number | null;
  total_reserve_in_usd: string | number | null;
  h24_price_change_percentage: string | number | null;
}

export interface Balances { total_value_usd: string | number | null; total_holdings: number | null; balances: Balance[] }

const base = new Set<string>(m.walletBase);

/** Sorts holdings into base assets, untrusted prices, tokens to check and the rest. */
export function pickHoldings(input: Balances) {
  let baseUsd = 0;
  let thin = 0;
  let thinUsd = 0;
  const tokens = new Map<string, { mint: string; symbol: string; name: string; valueUsd: number; priceChange24h: number | null }>();
  for (const b of input.balances ?? []) {
    const value = num(b.value_usd);
    if (!value || value <= 0) continue;
    if (b.token_type === 'native' || base.has(b.address)) { baseUsd += value; continue; }
    const reserve = num(b.total_reserve_in_usd);
    if (!isAddress(b.address) || reserve == null || reserve < m.wallet.minReserve) { thin++; thinUsd += value; continue; }
    const seen = tokens.get(b.address);
    if (seen) seen.valueUsd += value;
    else tokens.set(b.address, {
      mint: b.address, symbol: (b.symbol ?? '').slice(0, 18) || b.address.slice(0, 6), name: (b.name ?? '').slice(0, 60),
      valueUsd: value, priceChange24h: num(b.h24_price_change_percentage),
    });
  }
  const sorted = [...tokens.values()].sort((a, b) => b.valueUsd - a.valueUsd);
  const rest = sorted.slice(m.wallet.tokensMax);
  return {
    valueUsd: num(input.total_value_usd), holdings: input.total_holdings ?? input.balances?.length ?? 0, read: input.balances?.length ?? 0,
    baseUsd, thin, thinUsd, beyond: rest.length, beyondUsd: rest.reduce((sum, t) => sum + t.valueUsd, 0),
    toCheck: sorted.slice(0, m.wallet.tokensMax),
  };
}

export const exitLevel = (share: number | null): ExitLevel =>
  share == null ? 'Unknown' : share <= m.exit.high ? 'High' : share <= m.exit.medium ? 'Medium' : 'Low';

type Picked = ReturnType<typeof pickHoldings>;

/** Holding rows from the token rows found for them (snapshot or live), with shares and Exit Capacity. */
export function holdingRows(picked: Picked, found: Map<string, { row: TokenRow; source: 'snapshot' | 'live' }>, seed: string): WalletHolding[] {
  const checkedUsd = picked.toCheck.reduce((sum, t) => sum + t.valueUsd, 0);
  return picked.toCheck.map((t) => {
    const hit = found.get(t.mint);
    const row = hit?.row;
    const reserve = row?.metrics.reserveUsd ?? null;
    const positionShare = reserve ? t.valueUsd / reserve : null;
    const exit = exitLevel(positionShare);
    const slots: Slots = { share: slot.pct(positionShare), reserve_usd: slot.usd(reserve) };
    return {
      mint: t.mint, symbol: row?.symbol || t.symbol, name: row?.name || t.name, image: row?.image ?? null,
      valueUsd: t.valueUsd, share: checkedUsd ? t.valueUsd / checkedUsd : 0, priceChange24h: t.priceChange24h,
      source: hit?.source ?? 'none', state: row?.state ?? null, code: row?.code ?? null, score: row ? row.score : null,
      reason: row ? row.reason : say('WALLET_NO_POOL', 'wallet_reason', {}, seed) ?? '',
      reserveUsd: reserve, positionShare, exit,
      exitText: say(`EXIT_${exit.toUpperCase()}`, 'wallet_exit', slots, `${seed}|${t.mint}`) ?? '',
    };
  });
}

/** Totals, mixes and the generated summary. Pure: the frozen-case test replays it. */
export function summarize(picked: Picked, holdings: WalletHolding[], info: Meta, readAt: string, seed: string): Omit<WalletCheck, 'holdings'> & { holdings: WalletHolding[] } {
  const checkedUsd = holdings.reduce((sum, h) => sum + h.valueUsd, 0);
  const shareOf = (keep: (h: WalletHolding) => boolean) => holdings.filter(keep).reduce((sum, h) => sum + h.share, 0);
  const countOf = (keep: (h: WalletHolding) => boolean) => holdings.filter(keep).length;
  const mix = states.map((state) => ({
    state: state as State, count: countOf((h) => h.state === state),
    valueUsd: holdings.filter((h) => h.state === state).reduce((sum, h) => sum + h.valueUsd, 0), share: shareOf((h) => h.state === state),
  })).filter((entry) => entry.count > 0);
  const levels: ExitLevel[] = ['High', 'Medium', 'Low', 'Unknown'];
  const exits = levels.map((level) => ({ level, count: countOf((h) => h.exit === level), share: shareOf((h) => h.exit === level) }))
    .filter((entry) => entry.count > 0);
  const risky = (h: WalletHolding) => h.state === 'Zombie' || h.state === 'Declining' || h.state === 'Dormant';
  const risk = shareOf(risky);
  const low = shareOf((h) => h.exit === 'Low');
  const live = countOf((h) => h.source === 'live');
  const clear = holdings.length > 0 && holdings.every((h) => (h.state === 'Alive' || h.state === 'Reviving') && (h.exit === 'High' || h.exit === 'Medium'));

  const slots: Slots = {
    ...constants, risk_share: slot.pct(risk), low_share: slot.pct(low), checked: slot.count(holdings.length),
    checked_usd: slot.usd(checkedUsd), total_usd: slot.usd(picked.valueUsd), as_of: slot.time(info.asOf), read_at: slot.time(readAt),
  };
  const headlineCode = !holdings.length ? 'WALLET_HEADLINE_EMPTY' : clear ? 'WALLET_HEADLINE_CLEAR'
    : risk > 0 && risk >= low ? 'WALLET_HEADLINE_RISK' : low > 0 ? 'WALLET_HEADLINE_EXIT' : null;
  const headline = (headlineCode && say(headlineCode, 'wallet_headline', slots, seed)) || '';
  const emphasis = headlineCode === 'WALLET_HEADLINE_RISK' ? slots.risk_share : headlineCode === 'WALLET_HEADLINE_EXIT' ? slots.low_share : null;
  const highlight = emphasis ? format(emphasis) : '';

  const largest = holdings[0];
  const points = [
    ...[...mix].sort((a, b) => b.share - a.share).map((entry) =>
      say('WALLET_STATE', 'wallet_point', { state: slot.text(entry.state), count: slot.count(entry.count), checked: slot.count(holdings.length), share: slot.pct(entry.share) }, seed)),
    largest && say('WALLET_LARGEST', 'wallet_point', {
      ticker: slot.ticker(largest.symbol), share: slot.pct(largest.share), state: slot.text(largest.state), level: slot.text(largest.exit),
    }, seed),
    low > 0 && say('WALLET_LOW_EXIT', 'wallet_point', { ...constants, count: slot.count(countOf((h) => h.exit === 'Low')), checked: slot.count(holdings.length), share: slot.pct(low) }, seed),
    live > 0 && say('WALLET_LIVE', 'wallet_point', { count: slot.count(live), checked: slot.count(holdings.length) }, seed),
    picked.thin > 0 && say('WALLET_THIN', 'wallet_point', { ...constants, count: slot.count(picked.thin), value_usd: slot.usd(picked.thinUsd) }, seed),
    picked.beyond > 0 && say('WALLET_BEYOND', 'wallet_point', { count: slot.count(picked.beyond), value_usd: slot.usd(picked.beyondUsd), checked: slot.count(holdings.length) }, seed),
    picked.baseUsd > 0 && say('WALLET_BASE', 'wallet_point', { value_usd: slot.usd(picked.baseUsd) }, seed),
  ].filter((text): text is string => !!text);

  const notes = [
    { label: 'Exit Capacity', text: say('WALLET_NOTE_EXIT', 'wallet_note', constants, seed) ?? '' },
    { label: 'Lifecycle state', text: say('WALLET_NOTE_STATE', 'wallet_note', slots, seed) ?? '' },
    ...(holdings.some((h) => h.state === 'Zombie') ? [{ label: 'Zombie', text: say('NOTE_ZOMBIE', 'notice', {}, seed) ?? '' }] : []),
  ].filter((note) => note.text);

  return {
    meta: info, readAt,
    totals: {
      valueUsd: picked.valueUsd, holdings: picked.holdings, read: picked.read, checked: holdings.length, checkedUsd, baseUsd: picked.baseUsd,
      thin: picked.thin, thinUsd: picked.thinUsd, beyond: picked.beyond, beyondUsd: picked.beyondUsd, live,
    },
    mix, exits,
    narrative: { headline, highlight, body: say('WALLET_BODY', 'wallet_body', slots, seed) ?? '', points, notes },
    holdings,
  };
}

/** Wallet Check cannot run: no Analyst key, or CoinGecko refused. The message names no address. */
export class WalletUnavailable extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

/** Balances kept 10 minutes under a SHA-256 of the address, without the address itself. */
const balancesCache = new LRUCache<string, Balances>({ max: 200, ttl: 10 * 60000 });
const digest = (address: string) => createHash('sha256').update(address).digest('hex');

async function balances(address: string): Promise<Balances> {
  const id = digest(address);
  const hit = balancesCache.get(id);
  if (hit) return hit;
  if (sourceMode() !== 'pro') throw new WalletUnavailable(503, 'Wallet Check needs a CoinGecko Analyst key (COINGECKO_API).');
  let response: any;
  try {
    response = await cgUncached(`/onchain/wallets/${address}/balances`, { networks: 'solana', per_page: m.wallet.holdingsRead, sort: 'value_usd_desc' });
  } catch (error) {
    // The upstream error text can contain the request path, so only the status travels on.
    const status = (error as { status?: number }).status ?? 502;
    if (status === 404) throw new NotFound('CoinGecko lists no Solana holdings for this address.');
    throw new WalletUnavailable(status === 429 ? 429 : 502, status === 429 ? 'CoinGecko rate limit reached. Try again in a minute.' : 'CoinGecko could not return this wallet\'s holdings. Try again shortly.');
  }
  const attributes = response?.data?.attributes ?? {};
  const kept: Balances = {
    total_value_usd: attributes.total_value_usd ?? null, total_holdings: attributes.total_holdings ?? null,
    balances: (attributes.balances ?? []).filter((b: Balance & { network?: string }) => !b.network || b.network === 'solana').map((b: Balance) => ({
      address: b.address, token_type: b.token_type, name: b.name, symbol: b.symbol, value_usd: b.value_usd,
      total_reserve_in_usd: b.total_reserve_in_usd, h24_price_change_percentage: b.h24_price_change_percentage,
    })),
  };
  balancesCache.set(id, kept);
  return kept;
}

/** The full check: CoinGecko balances, then each picked token from the latest snapshot or a live pool read. */
export async function walletCheck(address: string): Promise<WalletCheck> {
  const picked = pickHoldings(await balances(address));
  if (!picked.read) throw new NotFound('CoinGecko lists no Solana holdings for this address.');

  const snapshot = await latestSnapshot();
  const info = await meta(snapshot);
  const observed = new Map((snapshot ? await rowsOf(snapshot.id) : []).map((row) => [row.mint, row]));
  const found = new Map<string, { row: TokenRow; source: 'snapshot' | 'live' }>();
  for (const token of picked.toCheck) {
    const row = observed.get(token.mint);
    if (row) { found.set(token.mint, { row, source: 'snapshot' }); continue; }
    try {
      found.set(token.mint, { row: await liveRow(token.mint), source: 'live' });
    } catch (error) {
      if (!(error instanceof NotFound)) throw error;
    }
  }
  const readAt = new Date().toISOString();
  // The seed never carries the address itself.
  const seed = `${digest(address).slice(0, 16)}|${info.asOf ?? readAt}`;
  return summarize(picked, holdingRows(picked, found, seed), info, readAt, seed);
}
