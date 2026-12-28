import { createHash } from 'node:crypto';
import { isAddress } from '@solana/kit';
import { LRUCache } from 'lru-cache';
import { methodology as m, states } from '../shared/methodology.ts';
import type { DurabilityLevel, ExitLevel, GoldenStage, LiquidityFlow, Meta, OutcomeTable, State, TokenRow, WalletCheck, WalletGrade, WalletHolding, WalletLiquidityRisk, WalletLiquidityRow } from '../shared/types.ts';
import { cgUncached, creditsPaused, num, sourceMode } from './coingecko.ts';
import { constants } from './copy/narratives.ts';
import { format, say, slot, type Slots } from './copy/render.ts';
import { heldSince, latestSnapshot, meta, moveChecks, observationsNear, outcomeTable, rowsOf } from './store.ts';
import { fourReads } from '../shared/regime.ts';
import { regimeSummary } from './lifecycle/regime.ts';
import { entryHolds } from './lifecycle/flow.ts';
import { liquidityFlow } from './lifecycle/liquidity.ts';
import { durabilityLevel } from './lifecycle/durability.ts';
import { liveRow, NotFound } from './views/autopsy.ts';
import { cachedScreener } from './views/cached.ts';

/**
 * Wallet Check: a wallet's Solana holdings, each token's lifecycle state and the position's Exit Capacity.
 * See docs/CONCEPT.md#wallet-check. Read-only: an address in, no signature, nothing stored.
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

import { exitLevel } from './exit.ts';

export { exitLevel };

type Picked = ReturnType<typeof pickHoldings>;

/** Holding rows from the token rows found for them (snapshot or live), with shares and Exit Capacity. */
/** A holding's token as read: its row, where it came from, and what the snapshot adds to it. */
type Found = { row: TokenRow; source: 'snapshot' | 'live'; durability?: DurabilityLevel; liquidity?: LiquidityFlow; golden?: GoldenStage['stage'] };

/** A holding before its wallet grade, which needs the snapshot time. */
export type HoldingRow = Omit<WalletHolding, 'grade' | 'trend' | 'flags'>;

export function holdingRows(picked: Picked, found: Map<string, Found>, seed: string): HoldingRow[] {
  const checkedUsd = picked.toCheck.reduce((sum, t) => sum + t.valueUsd, 0);
  return picked.toCheck.map((t) => {
    const hit = found.get(t.mint);
    const row = hit?.row;
    const reserve = row?.metrics.reserveUsd ?? null;
    const trades = row?.metrics.golden;
    const positionShare = reserve ? t.valueUsd / reserve : null;
    const exit = exitLevel(positionShare);
    const slots: Slots = { share: slot.pct(positionShare), reserve_usd: slot.usd(reserve) };
    return {
      mint: t.mint, pool: row?.pool ?? null, wallets24h: row?.metrics.wallets?.h24 ?? null, buyers24h: row?.metrics.buyers24h ?? null, sellers24h: row?.metrics.sellers24h ?? null, volume24h: row?.metrics.volume?.h24 ?? null, symbol: row?.symbol || t.symbol, name: row?.name || t.name, image: row?.image ?? null,
      valueUsd: t.valueUsd, share: checkedUsd ? t.valueUsd / checkedUsd : 0, priceChange24h: t.priceChange24h,
      source: hit?.source ?? 'none', state: row?.state ?? null, code: row?.code ?? null, score: row ? row.score : null,
      ...(row?.signals?.length ? { signals: row.signals } : {}),
      ...(trades?.complete ? {
        largeEntries: { of: trades.entries.length, held: trades.entries.filter(entryHolds).length, read: trades.read, at: trades.readAt },
      } : {}),
      reason: row ? row.reason : say('WALLET_NO_POOL', 'wallet_reason', {}, seed) ?? '',
      reserveUsd: reserve, positionShare, exit,
      exitText: say(`EXIT_${exit.toUpperCase()}`, 'wallet_exit', slots, `${seed}|${t.mint}`) ?? '',
      // Only a snapshot row has a recorded move; a live read has no history.
      move: hit?.source === 'snapshot' && row?.previousState && row.changedAt && row.previousState !== 'Unknown' && row.state !== 'Unknown'
        ? { from: row.previousState, to: row.state, at: row.changedAt } : null,
      ...(hit?.durability ? { durability: hit.durability } : {}),
      ...(hit?.liquidity ? { liquidity: hit.liquidity } : {}),
      ...(hit?.golden ? { golden: hit.golden } : {}),
    };
  });
}


const fadedStates = new Set<State>(['Declining', 'Zombie', 'Dormant']);
const activeStates = new Set<State>(['Golden', 'Alive', 'Reviving']);
const flagOrder = { risk: 0, watch: 1, good: 2, info: 3 } as const;

/**
 * Wallet grade of one holding, docs/CONCEPT.md#wallet-check. Risk: Zombie, Declining or Dormant, a move into one
 * of them within `wallet.movedHours`, Outflow or LP removed, or a Low exit. Watch: a Medium exit, an Unsettled state,
 * a Golden setup that did not confirm, or an Inflow. Ok: a classified state with neither. Unread: no classified state.
 */
export function gradeHolding(h: HoldingRow, asOf: number, seed: string): WalletHolding {
  const flags: WalletHolding['flags'] = [];
  const add = (kind: WalletHolding['flags'][number]['kind'], key: string, slots: Slots = {}) => {
    const text = say(key, 'wallet_flag', { ...constants, ...slots }, `${seed}|${h.mint}|${key}`);
    if (text) flags.push({ kind, key, text });
  };
  const recent = h.move && asOf - Date.parse(h.move.at) <= m.wallet.movedHours * 3600000 && Date.parse(h.move.at) <= asOf ? h.move : null;
  const flow = h.liquidity;
  const window = slot.text(flow?.hours == null ? null : `${Math.round(flow.hours)}h`);
  if (h.state === 'Zombie') add('risk', 'WFLAG_ZOMBIE', { score: slot.count(h.score) });
  if (h.state === 'Declining') add('risk', 'WFLAG_DECLINING');
  if (h.state === 'Dormant') add('risk', 'WFLAG_DORMANT');
  if (recent && fadedStates.has(recent.to)) add('risk', 'WFLAG_MOVED_DOWN', { from: slot.text(recent.from), to: slot.text(recent.to), at: slot.time(recent.at) });
  if (recent && activeStates.has(recent.to)) add('good', 'WFLAG_MOVED_UP', { from: slot.text(recent.from), to: slot.text(recent.to), at: slot.time(recent.at) });
  if (flow?.level === 'Outflow') add('risk', 'WFLAG_OUTFLOW', { change: slot.change(flow.change), window });
  if (flow?.lp === 'removed') add('risk', 'WFLAG_LP_REMOVED', { depth: slot.change(flow.depth) });
  if (h.exit === 'Low') add('risk', 'WFLAG_EXIT_LOW', { share: slot.pct(h.positionShare) });
  if (h.exit === 'Medium') add('watch', 'WFLAG_EXIT_MEDIUM', { share: slot.pct(h.positionShare) });
  if (h.durability === 'Unsettled') add('watch', 'WFLAG_UNSETTLED');
  if (h.golden === 'lost') add('watch', 'WFLAG_GOLDEN_LOST');
  if (flow?.level === 'Inflow') add('watch', 'WFLAG_INFLOW', { change: slot.change(flow.change), window });
  if (h.state === 'Golden') add('good', 'WFLAG_GOLDEN');
  if (h.golden === 'setup') add('good', 'WFLAG_SETUP');
  if (h.durability === 'Settled') add('good', 'WFLAG_SETTLED');
  if (flow?.level === 'Steady') add('info', 'WFLAG_STEADY', { change: slot.change(flow.change), window });
  if (h.source === 'live') add('info', 'WFLAG_LIVE');
  if (h.state === 'Unknown') add('info', 'WFLAG_UNKNOWN');
  flags.sort((a, b) => flagOrder[a.kind] - flagOrder[b.kind]);
  const classified = h.state != null && h.state !== 'Unknown';
  const grade: WalletGrade = !classified ? 'unread' : flags.some((f) => f.kind === 'risk') ? 'risk' : flags.some((f) => f.kind === 'watch') ? 'watch' : 'ok';
  const slowing = (recent && fadedStates.has(recent.to)) || flow?.level === 'Outflow' || flow?.lp === 'removed';
  const gaining = (recent && activeStates.has(recent.to)) || h.state === 'Golden' || h.golden === 'setup';
  const trend = slowing ? 'slowing' : gaining ? 'gaining' : null;
  return { ...h, grade, trend, flags };
}

/** Totals, mixes and the generated summary. Pure: the frozen-case test replays it. */
export function summarize(picked: Picked, rows: HoldingRow[], info: Meta, readAt: string, seed: string, outcomes: OutcomeTable | null = null): WalletCheck {
  const asOfTime = info.asOf ? Date.parse(info.asOf) : Date.parse(readAt);
  // The four reads of each holding, docs/CONCEPT.md#did-it-hold: the same rules as Token Screener and Token Autopsy.
  const holdings = rows.map((row) => ({
    ...gradeHolding(row, asOfTime, seed),
    reads: fourReads({
      state: row.state, liquidity: row.liquidity, durability: row.durability,
      metrics: { wallets: { h1: null, h6: null, h24: row.wallets24h ?? null }, buyers24h: row.buyers24h ?? null, sellers24h: row.sellers24h ?? null, reserveUsd: row.reserveUsd },
    }, outcomes),
  }));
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
  // Lifecycle moves: holdings whose token changed state within `wallet.movedHours` of the snapshot.
  const asOf = info.asOf ? Date.parse(info.asOf) : Date.parse(readAt);
  const movedRecently = (h: WalletHolding) => !!h.move && asOf - Date.parse(h.move.at) <= m.wallet.movedHours * 3600000 && Date.parse(h.move.at) <= asOf;
  const moved = holdings.filter(movedRecently);
  const movedShare = shareOf(movedRecently);
  const clear = holdings.length > 0 && holdings.every((h) => (h.state === 'Golden' || h.state === 'Alive' || h.state === 'Reviving') && (h.exit === 'High' || h.exit === 'Medium'));

  const slots: Slots = {
    ...constants, risk_share: slot.pct(risk), low_share: slot.pct(low), checked: slot.count(holdings.length),
    moved: slot.count(moved.length), moved_share: slot.pct(movedShare), hours: slot.count(m.wallet.movedHours),
    checked_usd: slot.usd(checkedUsd), total_usd: slot.usd(picked.valueUsd), as_of: slot.time(info.asOf), read_at: slot.time(readAt),
  };
  const headlineCode = !holdings.length ? 'WALLET_HEADLINE_EMPTY' : moved.length ? 'WALLET_HEADLINE_MOVED' : clear ? 'WALLET_HEADLINE_CLEAR'
    : risk > 0 && risk >= low ? 'WALLET_HEADLINE_RISK' : low > 0 ? 'WALLET_HEADLINE_EXIT' : null;
  const headline = (headlineCode && say(headlineCode, 'wallet_headline', slots, seed)) || '';
  const emphasis = headlineCode === 'WALLET_HEADLINE_MOVED' ? slots.moved_share : headlineCode === 'WALLET_HEADLINE_RISK' ? slots.risk_share : headlineCode === 'WALLET_HEADLINE_EXIT' ? slots.low_share : null;
  const highlight = emphasis ? format(emphasis) : '';

  const largest = holdings[0];
  const points = [
    ...moved.map((h) => say('WALLET_MOVE', 'wallet_point', {
      ticker: slot.ticker(h.symbol), from: slot.text(h.move!.from), to: slot.text(h.move!.to), at: slot.time(h.move!.at), share: slot.pct(h.share),
    }, `${seed}|${h.mint}`)),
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

  const gradeKeys: WalletGrade[] = ['risk', 'watch', 'ok', 'unread'];
  const grades = gradeKeys.map((grade) => {
    const list = holdings.filter((h) => h.grade === grade);
    const share = list.reduce((sum, h) => sum + h.share, 0);
    return { grade, count: list.length, share, mints: list.map((h) => h.mint),
      text: list.length ? say(`WGRADE_${grade.toUpperCase()}`, 'wallet_grade', { count: slot.count(list.length), share: slot.pct(share) }, seed) ?? '' : '' };
  });
  const trends = (['gaining', 'slowing'] as const).map((trend) => {
    const list = holdings.filter((h) => h.trend === trend);
    const share = list.reduce((sum, h) => sum + h.share, 0);
    return { trend, count: list.length, share, mints: list.map((h) => h.mint),
      text: list.length ? say(`WTREND_${trend.toUpperCase()}`, 'wallet_grade', { count: slot.count(list.length), share: slot.pct(share), hours: slot.count(m.wallet.movedHours) }, seed) ?? '' : '' };
  });

  return {
    meta: info, readAt, grades, trends,
    totals: {
      valueUsd: picked.valueUsd, holdings: picked.holdings, read: picked.read, checked: holdings.length, checkedUsd, baseUsd: picked.baseUsd,
      thin: picked.thin, thinUsd: picked.thinUsd, beyond: picked.beyond, beyondUsd: picked.beyondUsd, live,
      moved: moved.length, movedShare,
    },
    mix, exits,
    narrative: { headline, highlight, body: say('WALLET_BODY', 'wallet_body', slots, seed) ?? '', points, notes },
    holdings,
    liquidity: walletLiquidity(holdings, seed),
    regime: regimeSummary(holdings.map((h) => ({ mint: h.mint, weight: h.valueUsd, reads: h.reads })), 'wallet', seed),
    outcomes,
  };
}

const exitRank: Record<ExitLevel, number> = { High: 3, Medium: 2, Low: 1, Unknown: 0 };
const riskOrder: WalletLiquidityRow['risk'][] = ['lp_removed', 'narrowed', 'outflow', 'inflow', 'steady'];

/**
 * Liquidity risk to the wallet's own holdings, docs/CONCEPT.md#wallet-check: each holding's Liquidity Flow read as
 * what it did to this position. The same position (value now) is set against the pool reserve then and now, so a
 * fall of the reserve shows as a larger share of the pool and, past a limit, a lower Exit Capacity level. Holdings
 * only: the market-wide Liquidity map stays on Market Pulse.
 */
export function walletLiquidity(holdings: WalletHolding[], seed: string): WalletLiquidityRisk {
  const rows: WalletLiquidityRow[] = holdings.filter((h) => h.liquidity && h.liquidity.level !== 'Unknown').map((h) => {
    const flow = h.liquidity!;
    const positionBefore = flow.reserveBefore && flow.reserveBefore > 0 ? h.valueUsd / flow.reserveBefore : null;
    const positionNow = flow.reserveNow && flow.reserveNow > 0 ? h.valueUsd / flow.reserveNow : null;
    const exitBefore = exitLevel(positionBefore);
    const exitNow = exitLevel(positionNow);
    const narrowed = exitBefore !== 'Unknown' && exitNow !== 'Unknown' && exitRank[exitNow] < exitRank[exitBefore];
    const risk: WalletLiquidityRow['risk'] = flow.lp === 'removed' ? 'lp_removed' : narrowed ? 'narrowed' : flow.level === 'Outflow' ? 'outflow' : flow.level === 'Inflow' ? 'inflow' : 'steady';
    const text = say('WALLET_LIQ_ROW', 'wallet_liquidity', {
      before: slot.pct(positionBefore), now: slot.pct(positionNow), exit_before: slot.text(exitBefore), exit_now: slot.text(exitNow),
    }, `${seed}|${h.mint}`) ?? '';
    return { mint: h.mint, pool: h.pool ?? null, symbol: h.symbol, image: h.image, valueUsd: h.valueUsd, share: h.share, flow, positionBefore, positionNow, exitBefore, exitNow, risk, text };
  }).sort((a, b) => riskOrder.indexOf(a.risk) - riskOrder.indexOf(b.risk) || b.share - a.share);
  const group = (keep: (row: WalletLiquidityRow) => boolean) => {
    const list = rows.filter(keep);
    return { count: list.length, share: list.reduce((sum, row) => sum + row.share, 0), valueUsd: list.reduce((sum, row) => sum + row.valueUsd, 0) };
  };
  const levels = {
    Inflow: group((row) => row.flow.level === 'Inflow'), Steady: group((row) => row.flow.level === 'Steady'), Outflow: group((row) => row.flow.level === 'Outflow'),
  };
  const lpRemoved = group((row) => row.risk === 'lp_removed');
  const narrowed = group((row) => row.exitNow !== 'Unknown' && row.exitBefore !== 'Unknown' && exitRank[row.exitNow] < exitRank[row.exitBefore]);
  const params = { flow_move: slot.pct(m.liquidityFlow.move), flow_hours: slot.text(`${m.liquidityFlow.hours}h`) };
  const unread = holdings.length - rows.length;
  const text = [
    !rows.length ? say('WALLET_LIQ_NONE', 'wallet_liquidity', { ...params, of: slot.count(holdings.length) }, seed)
      : levels.Outflow.count ? say('WALLET_LIQ_OUT', 'wallet_liquidity', { ...params, count: slot.count(levels.Outflow.count), share: slot.pct(levels.Outflow.share), value: slot.usd(levels.Outflow.valueUsd) }, seed)
        : say('WALLET_LIQ_NO_OUT', 'wallet_liquidity', { ...params, read: slot.count(rows.length), of: slot.count(holdings.length) }, seed),
    lpRemoved.count ? say('WALLET_LIQ_LP', 'wallet_liquidity', { count: slot.count(lpRemoved.count), share: slot.pct(lpRemoved.share) }, seed) : null,
    narrowed.count ? say('WALLET_LIQ_NARROWED', 'wallet_liquidity', { ...params, count: slot.count(narrowed.count), share: slot.pct(narrowed.share) }, seed) : null,
    levels.Inflow.count ? say('WALLET_LIQ_IN', 'wallet_liquidity', { ...params, count: slot.count(levels.Inflow.count), share: slot.pct(levels.Inflow.share) }, seed) : null,
    rows.length && unread ? say('WALLET_LIQ_UNREAD', 'wallet_liquidity', { ...params, unread: slot.count(unread) }, seed) : null,
  ].filter((line): line is string => !!line);
  return { hours: m.liquidityFlow.hours, read: rows.length, of: holdings.length, levels, lpRemoved, narrowed, rows, text };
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
    if ((error as Error).message === creditsPaused) throw new WalletUnavailable(503, creditsPaused);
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
  const found = new Map<string, Found>();
  // Liquidity Flow and the Golden stage of snapshot rows, from the Token Screener read of the same snapshot.
  const screened = snapshot ? new Map((await cachedScreener()).tokens.map((row) => [row.mint, row])) : new Map<string, TokenRow>();
  for (const token of picked.toCheck) {
    const row = observed.get(token.mint);
    const screen = screened.get(token.mint);
    if (row) { found.set(token.mint, { row, source: 'snapshot', liquidity: screen?.liquidity, golden: screen?.golden?.stage }); continue; }
    try {
      found.set(token.mint, { row: await liveRow(token.mint), source: 'live' });
    } catch (error) {
      if (!(error instanceof NotFound)) throw error;
    }
  }
  // State Durability for holdings read from the snapshot: the same run and churn as Token Screener.
  if (snapshot) {
    const mints = [...found].filter(([, hit]) => hit.source === 'snapshot').map(([mint]) => mint);
    const churnSince = new Date(snapshot.asOf.getTime() - m.durability.churnHours * 3600000);
    const [runs, checks] = await Promise.all([heldSince(mints, snapshot.asOf), moveChecks(churnSince, snapshot.asOf, mints)]);
    for (const mint of mints) {
      const run = runs.get(mint);
      const hit = found.get(mint)!;
      hit.durability = durabilityLevel({
        state: hit.row.state, observed: !!run, snapshots: run?.snapshots ?? 0,
        hours: run ? (snapshot.asOf.getTime() - Date.parse(run.since)) / 3600000 : null,
        recentMoves: checks.filter((check) => check.mint === mint).length,
      });
    }
  }
  // Liquidity Flow for tokens the snapshot has no flow for (live reads, or no reading 6h before the snapshot): the
  // reading now against the token's stored observation nearest `liquidityFlow.hours` earlier, same pool and tolerance.
  const now = new Date();
  const missing = [...found].filter(([, hit]) => !hit.liquidity || hit.liquidity.level === 'Unknown').map(([mint]) => mint);
  if (missing.length) {
    const reference = (mint: string) => (found.get(mint)!.source === 'snapshot' && snapshot ? snapshot.asOf : now);
    const groups = new Map<number, string[]>();
    for (const mint of missing) groups.set(reference(mint).getTime(), [...(groups.get(reference(mint).getTime()) ?? []), mint]);
    for (const [at, mints] of groups) {
      const asOf = new Date(at);
      const earlier = await observationsNear(mints, new Date(at - m.liquidityFlow.hours * 3600000), m.liquidityFlow.toleranceHours * 3600000);
      for (const mint of mints) {
        const before = earlier.get(mint);
        if (!before) continue;
        const hit = found.get(mint)!;
        const flow = liquidityFlow({ pool: hit.row.pool, dex: hit.row.dex, metrics: hit.row.metrics, mint }, { pool: hit.row.pool, dex: hit.row.dex, metrics: before.metrics, asOf: before.asOf },
          asOf, `${mint}|${asOf.toISOString()}|liquidity`);
        if (flow.level !== 'Unknown') hit.liquidity = flow;
      }
    }
  }
  const readAt = new Date().toISOString();
  // The seed never carries the address itself.
  const seed = `${digest(address).slice(0, 16)}|${info.asOf ?? readAt}`;
  const outcomes = snapshot ? await outcomeTable(snapshot.asOf).catch(() => null) : null;
  return summarize(picked, holdingRows(picked, found, seed), info, readAt, seed, outcomes);
}
