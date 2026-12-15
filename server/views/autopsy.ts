import { solscanTx } from '../../shared/links.ts';
import { stateGlossary, tokenRead } from '../copy/read.ts';
import { eq } from 'drizzle-orm';
import { methodology } from '../../shared/methodology.ts';
import type { TokenDepth, Autopsy, AutopsyPin, Transition, Candle, EvidenceItem, LiquidityEvent, Metrics, State, TokenRow, Trade } from '../../shared/types.ts';
import { cg, num, solana, sourceMode } from '../coingecko.ts';
import { db } from '../db/client.ts';
import { tokens } from '../db/schema.ts';
import { poolAge, scoreOf, walletConcentration, zombieSignals } from '../detectors/zombie.ts';
import { constants, nearest, rates, stateShort } from '../copy/narratives.ts';
import { join, say, slot, type Slots } from '../copy/render.ts';
import { exitEstimate, exitTrend, probeExit, type HolderInput } from '../exit.ts';
import { lifecycleStory } from './story.ts';
import { stateDurability } from '../lifecycle/durability.ts';
import { tradingStructure } from '../lifecycle/structure.ts';
import { goldenHistory } from '../lifecycle/golden.ts';
import { poolActivity, type PoolInput } from '../lifecycle/pools.ts';
import { stateMargins } from '../lifecycle/margins.ts';
import { liquidityEventsRead, moveQuestions } from '../lifecycle/questions.ts';
import { flowWindowOk, liquidityFlow } from '../lifecycle/liquidity.ts';
import { tally } from '../lifecycle/confirm.ts';
import { classify, reserveBaseOf } from '../lifecycle/classify.ts';
import { tokenLens, withSample } from '../copy/watch.ts';
import { answerCards } from '../lifecycle/answer.ts';
import { liquidityAnswer } from '../lifecycle/backing.ts';
import { topTraders } from '../lifecycle/traders.ts';
import { holdersSeries } from '../lifecycle/holders.ts';
import { tradeRow } from '../lifecycle/flow.ts';
import { goldenStage } from '../copy/watch.ts';
import { stateOutcome, whoTrades } from '../lifecycle/strip.ts';
import { fourReads } from '../../shared/regime.ts';
import { categoryMap, poolDepth } from '../lifecycle/depth.ts';
import { latestSnapshot, latestTokenSnapshot, meta, stateOutcomes, moveChecks, recentTransitions, rowsOf, snapshotHistory, snapshotsTaken, snapshotVersion, storedEvidence, storeEvidence, tokenHistory } from '../store.ts';
import { dexName, mainPool, launchpadOf, normalizeList, sectorOf } from '../universe/pools.ts';

const usd = (value: number) => '$' + new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

export class NotFound extends Error {}

// Optional CoinGecko evidence may be queued behind snapshot collection.
const evidenceWaitMs = 4500;

async function optionalEvidence<T>(task: Promise<T>, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task.catch(() => fallback),
      new Promise<T>((resolve) => { timer = setTimeout(() => resolve(fallback), evidenceWaitMs); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** A token outside the cohort is read live and classified without history. */
export async function liveRow(mint: string): Promise<TokenRow> {
  const list = normalizeList(await cg(`${solana}/tokens/${mint}/pools`, { include: 'base_token,dex', page: 1 }, 10 * 60000))
    .filter((pool) => pool.mint === mint);
  const main = mainPool(list);
  if (!main) throw new NotFound('No Solana pools for this mint.');
  const now = new Date();
  const result = classify(main.metrics, null, main.poolCreatedAt, now.getTime(), `${mint}|${now.toISOString().slice(0, 13)}`);
  const row: TokenRow = {
    mint, pool: main.pool, symbol: main.symbol, name: main.name, image: main.image, dex: main.dex,
    launchpad: launchpadOf(mint, main.dex), sector: 'Unclassified', poolCreatedAt: main.poolCreatedAt,
    firstSeenAt: new Date().toISOString(), sources: [], trendingRank: null, metrics: main.metrics, previousState: null,
    changedAt: null, ...result, reason: '',
  };
  row.reason = stateShort(row);
  return row;
}


/** How the trades were read: every trade of a time window (`complete`), the newest pages of it, or the latest sample. */
export type TradeRead = { source: 'window' | 'sample'; complete: boolean; from: string | null };

/**
 * Trades of the pool from CoinGecko `trades/range` over the trade window, docs/METHODOLOGY.md#trade-window, paged by
 * cursor up to `tradeWindow.pages`. Falls back to the latest-trades sample when the range cannot be read.
 */
async function tradesOf(pool: string, moveAt: string | null): Promise<{ trades: Trade[]; read: TradeRead }> {
  const { hours, beforeMoveHours, maxHours, pages } = methodology.tradeWindow;
  const now = Date.now();
  const move = moveAt ? Date.parse(moveAt) : NaN;
  const reach = Number.isFinite(move) ? Math.max(hours * 3600000, now - move + beforeMoveHours * 3600000) : hours * 3600000;
  const from = Math.floor((now - Math.min(reach, maxHours * 3600000)) / 1000);
  // Minute-rounded `to` lets a page be cached across opens within the same minute.
  const to = Math.floor(now / 60000) * 60;
  const valid = (trade: Trade) => !!trade.wallet && trade.usd > 0;
  try {
    const trades: Trade[] = [];
    let cursor: string | null = null;
    // Stop paging before the evidence wait runs out: what was read is kept and named as not complete.
    const deadline = now + evidenceWaitMs - 1000;
    for (let page = 0; page < pages && (page === 0 || Date.now() < deadline); page++) {
      const response: any = await cg(`${solana}/pools/${pool}/trades/range`, { from, to, ...(cursor ? { cursor } : {}) }, 5 * 60000);
      trades.push(...(response?.data ?? []).map(tradeRow));
      cursor = response?.meta?.next_cursor ?? null;
      if (!cursor) break;
    }
    return { trades: trades.filter(valid), read: { source: 'window', complete: !cursor, from: new Date(from * 1000).toISOString() } };
  } catch {
    const response = await cg(`${solana}/pools/${pool}/trades`, {}, 5 * 60000);
    return { trades: (response?.data ?? []).map(tradeRow).filter(valid), read: { source: 'sample', complete: false, from: null } };
  }
}

async function candlesOf(pool: string, aggregate = 4, limit = 42): Promise<Candle[]> {
  const response = await cg(`${solana}/pools/${pool}/ohlcv/hour`, { aggregate, limit, currency: 'usd' }, 10 * 60000);
  return (response?.data?.attributes?.ohlcv_list ?? [])
    .map(([t, o, h, l, c, v]: number[]) => ({ t: t * 1000, o, h, l, c, v }))
    .sort((a: Candle, b: Candle) => a.t - b.t);
}

/** The main pool and the largest other pools that traded in 24h, each with 48 hourly candles. */
async function poolSet(mint: string, main: string, withCandles = true): Promise<PoolInput[]> {
  const list = normalizeList(await cg(`${solana}/tokens/${mint}/pools`, { include: 'base_token,dex', page: 1 }, 10 * 60000))
    .filter((pool) => pool.mint === mint && (pool.pool === main || (pool.metrics.trades.h24 ?? 0) > 0))
    .sort((a, b) => Number(b.pool === main) - Number(a.pool === main) || (b.metrics.reserveUsd ?? 0) - (a.metrics.reserveUsd ?? 0))
    .slice(0, methodology.pools.compare);
  return Promise.all(list.map(async (pool) => ({
    pool: pool.pool, dex: dexName(pool.dex), main: pool.pool === main, reserveUsd: pool.metrics.reserveUsd,
    candles: withCandles ? await candlesOf(pool.pool, 1, 48).catch(() => [] as Candle[]) : [],
  })));
}

/**
 * CoinGecko liquidity events of the pool when they can be read (`read`), else reserve changes between stored snapshots.
 * Only a CoinGecko event names an add or a removal; a reserve change between snapshots is read in USD.
 */
function liquidityEvents(response: { data?: { attributes: any }[] } | null, history: { asOf: Date; metrics: Metrics }[]): { events: LiquidityEvent[]; read: boolean } {
  if (response) {
    try {
      const events = (response.data ?? []).slice(0, liquidityEventsRead).map(({ attributes: a }): LiquidityEvent => ({
        at: a.block_timestamp, kind: a.kind,
        usd: (num(a.base_token_amount) ?? 0) * (num(a.base_token_price_in_usd) ?? 0) + (num(a.quote_token_amount) ?? 0) * (num(a.quote_token_price_in_usd) ?? 0),
        after: null, source: 'coingecko', tx: a.tx_hash ?? null,
      }));
      return { events, read: true };
    } catch { /* fall back to reserve changes between snapshots */ }
  }
  const events: LiquidityEvent[] = [];
  for (let index = 1; index < history.length; index++) {
    const before = history[index - 1].metrics.reserveUsd;
    const after = history[index].metrics.reserveUsd;
    if (!before || after == null || Math.abs(after / before - 1) < methodology.liquidityEvent) continue;
    events.push({ at: history[index].asOf.toISOString(), kind: after > before ? 'add' : 'remove', usd: after - before, after, source: 'snapshots', tx: null });
  }
  return { events: events.reverse().slice(0, liquidityEventsRead), read: false };
}

/** Trade sizes that repeat: rounded to two significant digits, the most common size and its share of trades. */
function repeating(trades: Trade[]) {
  const round = (value: number) => Number(value.toPrecision(2));
  const counts = new Map<number, number>();
  for (const trade of trades) counts.set(round(trade.usd), (counts.get(round(trade.usd)) ?? 0) + 1);
  const [size, count] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  const found = count >= methodology.repeatMin;
  const isRepeat = (value: number) => size != null && found && Math.abs(value - size) <= size * methodology.repeatBand;
  return {
    size: found ? size : null,
    count: found ? trades.filter((trade) => isRepeat(trade.usd)).length : 0,
    share: trades.length && found ? trades.filter((trade) => isRepeat(trade.usd)).length / trades.length : null,
    series: [...trades].reverse().map((trade) => ({ t: Date.parse(trade.at), usd: trade.usd, repeat: isRepeat(trade.usd) })),
  };
}

export { holdersSeries };

/** Outlook: which threshold moves the state next, with the current value. */
function watch({ state, metrics, code: rule }: TokenRow, signals: Autopsy['token']['signals'], seed: string) {
  const close = nearest(signals);
  const slots: Slots = {
    ...constants,
    signal: slot.text(close?.label.toLowerCase()),
    signal_ratio: slot.x(close ? close.value! / close.threshold : null),
    rate_ratio: slot.x(rates(metrics).rateRatio),
    volume_6h_quiet: slot.usd(rates(metrics).quietEarlier ? metrics.volume.h6 : null),
    trades_24h: slot.count(metrics.trades.h24),
  };
  const code = rule === 'STATE_UNKNOWN_THIN_RESERVE' ? rule
    : state === 'Alive' && !close ? 'STATE_ALIVE_CLEAR' : `STATE_${state.toUpperCase()}`;
  return say(code, 'autopsy_watch', slots, seed) ?? '';
}

/**
 * A finding pinned to its snapshot and move, docs/METHODOLOGY.md#pinned-findings. Links from Daily Research, the
 * Lifecycle Feed and Market Pulse carry the snapshot the finding was read at and the move it names, so the page opens
 * on that reading even after newer snapshots. This says which move the link named and what was recorded after it.
 */
/**
 * Volume of the last 24h against the 24h before it, from candles keyed by start time.
 * CoinGecko leaves out candles without trades, so the windows are read by timestamp, not by count:
 * a count would reach back past a gap and compare against a week-old candle.
 */
export function volumeChange24h(candles: Candle[], now: number): { change: number | null; prior: number | null } {
  const day = 24 * 3600000;
  const sum = (from: number, to: number) => candles.filter((c) => c.t >= from && c.t < to).reduce((total, c) => total + c.v, 0);
  const prior = sum(now - 2 * day, now - day);
  if (!candles.length) return { change: null, prior: null };
  return { change: prior > 0 ? sum(now - day, now + day) / prior - 1 : null, prior };
}

export function pinOf({ moveAt, snapshot, latest, moves, later, seed }: {
  moveAt: string | null;
  snapshot: { id: number; asOf: Date } | null; latest: { id: number; asOf: Date } | null;
  /** Moves up to the pinned snapshot, newest first; `later`: moves after it, newest first. */
  moves: Transition[]; later: Transition[]; seed: string;
}): AutopsyPin | null {
  if (!snapshot || !moveAt) return null;
  const at = Date.parse(moveAt);
  const move = moves.find((row) => Date.parse(row.at) === at) ?? null;
  const newer = [...later, ...moves.filter((row) => Date.parse(row.at) > at)];
  const last = newer[0];
  const isLatest = latest?.id === snapshot.id;
  const slots = { at: slot.time(snapshot.asOf), latest_at: slot.time(latest?.asOf), moved_at: slot.time(moveAt) };
  const text = [
    !move ? say('PIN_MOVE_MISSING', 'autopsy_pin', slots, seed)
      : last ? say('PIN_NEWER', 'autopsy_pin', {
        ...slots, from_state: slot.text(move.from), to_state: slot.text(move.to), n: slot.count(newer.length),
        next_from: slot.text(last.from), next_to: slot.text(last.to), next_at: slot.time(last.at),
      }, seed)
      : say(isLatest ? 'PIN_LATEST' : 'PIN_HELD', 'autopsy_pin', { ...slots, from_state: slot.text(move.from), to_state: slot.text(move.to) }, seed),
  ].filter((line): line is string => !!line);
  return {
    snapshotId: snapshot.id, snapshotAt: snapshot.asOf.toISOString(), latestId: latest?.id ?? null, latestAt: latest?.asOf.toISOString() ?? null,
    move, newer, current: !newer.length, text,
  };
}

export async function autopsy(mint: string, snapshotId?: number, pinnedMove?: string): Promise<Autopsy> {
  let snapshot = await latestSnapshot();
  const latest = snapshot;
  const latestId = snapshot?.id;
  if (snapshotId !== undefined && snapshotId !== latestId) {
    [snapshot] = await snapshotHistory(snapshotId);
    if (!snapshot) throw new NotFound('That snapshot is no longer available.');
  }
  let rows = snapshot ? await rowsOf(snapshot.id, snapshot.asOf) : [];
  let observed = rows.find((row) => row.mint === mint);
  if (!observed) {
    // A pinned link to a move keeps working when the token left the snapshot's rows: open its latest observation.
    if (snapshotId !== undefined && !pinnedMove) throw new NotFound('Token is not in that snapshot.');
    snapshot = await latestTokenSnapshot(mint);
    rows = snapshot ? await rowsOf(snapshot.id, snapshot.asOf) : [];
    observed = rows.find((row) => row.mint === mint);
  }
  const token = observed ?? await liveRow(mint);
  const until = snapshot?.asOf ?? new Date(token.firstSeenAt);
  const info = { ...await meta(snapshot), asOf: until.toISOString() };
  // Graded on the snapshot row, before the trade sample re-scores signals, so it matches Screener and Daily Research.
  const graded = snapshot ? tokenLens({ ...token }, rows.filter((row) => row.trendingRank != null), snapshot.asOf) : null;
  const database = await db();
  const [stored] = await database.select().from(tokens).where(eq(tokens.mint, mint));
  const archived = !!observed && snapshot?.id !== latestId;
  const [tradeRead, candles, allHistory, moves, tokenInfo, topHolders, poolInputs, later, liquidityResponse, holdersResponse] = await Promise.all([
    archived ? { trades: [] as Trade[], read: null as TradeRead | null } : optionalEvidence<{ trades: Trade[]; read: TradeRead | null }>(tradesOf(token.pool, token.changedAt), { trades: [], read: null }),
    archived ? [] : optionalEvidence(candlesOf(token.pool), []),
    tokenHistory(mint),
    recentTransitions(20, undefined, mint, until),
    // Read again when the stored info predates the CoinGecko coin id, so the page can link to the coin.
    (stored?.info && 'coingeckoId' in (stored.info as object)) || archived ? null : optionalEvidence(cg(`${solana}/tokens/${mint}/info`, {}, 6 * 3600000), null),
    !archived && sourceMode() === 'pro'
      ? optionalEvidence(cg(`${solana}/tokens/${mint}/top_holders`, { holders: 10 }, 3600000), null) : null,
    archived ? [] as PoolInput[] : optionalEvidence(poolSet(mint, token.pool), [] as PoolInput[]),
    pinnedMove && archived ? recentTransitions(20, new Date(until.getTime() + 1), mint) : [] as Transition[],
    !archived && sourceMode() === 'pro'
      ? optionalEvidence(cg(`${solana}/pools/${token.pool}/liquidity_events`, {}, 30 * 60000), null) : null,
    !archived && sourceMode() === 'pro'
      ? optionalEvidence(cg(`${solana}/tokens/${mint}/holders_chart`, { days: methodology.holders.days }, methodology.holders.cacheMinutes * 60000), null) : null,
  ]);
  const holderCounts = holdersSeries(holdersResponse);
  const { trades } = tradeRead;
  // Kept evidence is the read stored with its move: its coverage is not recorded, so it is named as a sample.
  let window: TradeRead | null = tradeRead.read;
  const history = allHistory.filter((row) => row.asOf <= until);
  // The event this page explains: the move a finding names, else the last move. Every block that compares around a move
  // reads this one, so a pinned link and its share card never mix the named move with a newer one.
  const pinned = pinnedMove ? moves.find((move) => Date.parse(move.at) === Date.parse(pinnedMove)) ?? null : null;
  const focus = pinned ?? moves[0] ?? null;
  // Before / At move compares need a move into the state read here, or a pinned move that may since have been followed.
  const focusAt = focus && (pinned || focus.to === token.state) ? focus.at : null;
  // Evidence kept with the move: a stored snapshot shows the trades and pool volume first read after the move, with that
  // read's own time. The newest snapshot reads them now, and keeps the first read of a move the read brackets.
  const kept = focus ? await storedEvidence(mint, new Date(focus.at)) : null;
  const keptUsed = archived && !!kept;
  if (keptUsed) {
    window = { source: 'sample', complete: false, from: null };
    trades.push(...kept.trades);
    poolInputs.push(...kept.pools);
  } else if (!archived && focus && !kept && trades.some((trade) => Date.parse(trade.at) < Date.parse(focus.at))
    && Date.now() - Date.parse(focus.at) <= methodology.pools.windowMaxHours * 3600000) {
    void storeEvidence({ mint, moveAt: new Date(focus.at), readAt: new Date(), trades, pools: poolInputs }).catch(() => undefined);
  }
  const attributes = tokenInfo?.data?.attributes;
  const details = (stored?.info ?? (attributes && {
    categories: attributes.categories ?? [], description: attributes.description, holders: attributes.holders,
    gtScore: attributes.gt_score, websites: attributes.websites ?? [],
  })) as any;
  if (attributes && !token.image && attributes.image_url !== 'missing.png') token.image = attributes.image_url ?? null;
  if (details && token.sector === 'Unclassified') token.sector = sectorOf(details.categories ?? [], token.launchpad);
  // Two sources on one page: the stored row (state, reason, signals, score) decides the state; the trade sample read now
  // recounts the signals as context. `token` keeps the stored values; the recount travels apart as `sample`.
  const readAt = keptUsed ? kept.readAt.toISOString() : archived ? null : new Date().toISOString();
  const signals = zombieSignals(token.metrics, trades, poolAge(token.poolCreatedAt, Date.parse(info.asOf ?? new Date().toISOString())));
  const score = scoreOf(signals);
  const storedSignals = token.signals?.length ? token.signals : signals;
  // The grade stays the snapshot's; a Top-5 concentration the trade sample shows is said beside it.
  const watchLens = graded ? withSample(graded, trades.length ? signals : null, `${mint}|${info.asOf ?? 'live'}`) : null;
  const wallets = walletConcentration(trades);
  const reserve = token.metrics.reserveUsd;

  // Exit Capacity: holder position against the pool reserve.
  const seed = `${mint}|${info.asOf ?? 'live'}`;
  const top10 = archived ? null : num(details?.holders?.distribution_percentage?.top_10);
  const holders: HolderInput = { top: null, top10Percent: top10, marketCapUsd: token.metrics.marketCapUsd, fdvUsd: token.metrics.fdvUsd };
  if (topHolders) holders.top = (topHolders.data?.attributes?.holders ?? [])
    .map((holder: any) => ({ value: num(holder.value), percentage: num(holder.percentage), label: holder.label ?? null }));
  const exit = exitEstimate(holders, reserve, seed);
  const { level } = exit;
  // Exit over time: the observation before the move in focus, or the first one recorded, against the reserve now.
  const lastAt = focus ? Date.parse(focus.at) : null;
  const earlier = (lastAt != null ? [...history].reverse().find((row) => row.asOf.getTime() < lastAt) : history[0]) ?? null;
  const earlierAt = earlier && earlier.asOf.toISOString() !== info.asOf ? earlier : null;
  exit.trend = exitTrend(exit.holderValueUsd, earlierAt
    ? { at: earlierAt.asOf.toISOString(), reserveUsd: (earlierAt.metrics as Metrics).reserveUsd } : null, reserve, seed);

  const timeline: Autopsy['timeline'] = [];
  if (token.poolCreatedAt) timeline.push({ state: 'Launch', at: token.poolCreatedAt });
  const firstState = history[0];
  if (firstState) timeline.push({ state: firstState.state as State, at: firstState.asOf.toISOString() });
  for (const move of [...moves].reverse()) timeline.push({ state: move.to, at: move.at });
  if (!firstState) timeline.push({ state: token.state, at: info.asOf ?? new Date().toISOString() });

  const { events: liquidity, read: liquidityRead } = liquidityEvents(liquidityResponse, history.map((row) => ({ asOf: row.asOf, metrics: row.metrics as Metrics })));
  const transitionEvidence = [...new Set([focus, ...moves].filter((move): move is Transition => !!move))].slice(0, 2).map((move): EvidenceItem => ({
    at: move.at, kind: 'State Transition', detail: move.detail, source: 'Token Pulse', url: null,
  }));
  const otherEvidence: EvidenceItem[] = [
    // A CoinGecko liquidity event names an add or a removal with its transaction. A reserve change between snapshots is
    // read in USD, so a price move changes it too: it is called a reserve change, never a removal.
    ...liquidity.map((event): EvidenceItem => {
      const reported = event.source === 'snapshots' ? null : event.kind;
      const before = event.after != null ? event.after - event.usd : null;
      const code = reported ? (reported === 'add' ? 'EVID_LIQ_ADD' : 'EVID_LIQ_REMOVE') : event.usd >= 0 ? 'EVID_RESERVE_UP' : 'EVID_RESERVE_DOWN';
      return {
        at: event.at, kind: reported ? (reported === 'add' ? 'Liquidity Add' : 'Liquidity Remove') : 'Reserve Change',
        detail: say(code, 'autopsy_evidence', {
          usd: slot.usd(Math.abs(event.usd)), change: slot.change(before ? event.usd / before : null), reserve_usd: slot.usd(event.after),
        }, `${seed}|${event.at}`) ?? '',
        source: solscanTx(event.tx) ? 'Solscan' : 'Token Pulse', url: solscanTx(event.tx),
      };
    }),
    ...[...trades].sort((a, b) => b.usd - a.usd).slice(0, 4).map((trade): EvidenceItem => ({
      at: trade.at, kind: trade.kind === 'sell' ? 'Large Sell' : 'Large Buy',
      detail: `${usd(trade.usd)} ${trade.kind} by ${trade.wallet.slice(0, 4)}…${trade.wallet.slice(-4)}`,
      source: solscanTx(trade.tx) ? 'Solscan' : 'Token Pulse', url: solscanTx(trade.tx),
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 6 - transitionEvidence.length);
  const evidence = [...transitionEvidence, ...otherEvidence].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  const first = candles[0];
  const last = candles.at(-1);
  const priceChange7d = first && last && first.o > 0 ? last.c / first.o - 1 : null;
  const volume = volumeChange24h(candles, Date.now());
  const firstReserve = history.find((row) => (row.metrics as Metrics).reserveUsd)?.metrics as Metrics | undefined;
  const hits = storedSignals.filter((signal) => signal.hit);
  const repeat = repeating(trades);
  const why = join([
    say('AUTOPSY_STATE', 'autopsy_why', { ticker: slot.ticker(token.symbol || token.mint.slice(0, 6)), state: slot.text(token.state), as_of: slot.time(info.asOf) }, seed),
    token.why,
    trades.length
      ? say('AUTOPSY_SAMPLE', 'autopsy_why', { ...constants, sample_n: slot.count(trades.length), score: slot.count(score) }, seed)
      : say('COV_NO_TRADE_SAMPLE', 'autopsy_why', {}, seed),
    repeat.share ? say('AUTOPSY_REPEATING', 'autopsy_why', { repeat_share: slot.pct(repeat.share), repeat_size: slot.usd(repeat.size) }, seed) : null,
    score >= methodology.zombieScore && token.state !== 'Zombie' ? say('NOTE_ZOMBIE', 'autopsy_why', {}, seed) : null,
  ]);

  const story = lifecycleStory(history.map((row) => ({ asOf: row.asOf, state: row.state as State, metrics: row.metrics as Metrics, score: row.score, code: row.code })),
    moves, { metrics: token.metrics, score: token.score, state: token.state, asOf: info.asOf }, exit.holderValueUsd, seed, focus);

  // State Durability: the current run, recent churn and how the move in focus (else the last classified one) held.
  const classifiedMove = (move: Transition | null) => (move && move.from !== 'Unknown' && move.to !== 'Unknown' ? move : null);
  const lastClassified = classifiedMove(focus) ?? moves.find((move) => classifiedMove(move));
  // The run starts at the last move into the state read here, else at the first observation; snapshots taken since count gaps.
  const runStart = moves[0] && moves[0].to === token.state ? new Date(moves[0].at) : history[0]?.asOf ?? null;
  const [baseChecks, taken] = await Promise.all([
    lastClassified ? moveChecks(new Date(0), until, { from: lastClassified.from, to: lastClassified.to }) : [],
    runStart ? snapshotsTaken(runStart, until) : null,
  ]);
  const baseTally = lastClassified ? { ...tally(baseChecks.map((row) => row.check)), since: baseChecks.map((row) => row.at).sort()[0] ?? null } : null;
  const durability = stateDurability({
    state: token.state, history: history.map((row) => ({ asOf: row.asOf, state: row.state as State })), moves,
    base: baseTally,
    asOf: info.asOf, seed, focus: lastClassified ?? null, after: later, taken,
  });

  // Trading structure around the move in focus: the observation before it, at it and now, and the trade sample split at it.
  const moveAt = focusAt;
  const atIndex = moveAt ? history.findIndex((row) => row.asOf.getTime() === Date.parse(moveAt)) : -1;
  const atRow = atIndex >= 0 ? history[atIndex] : null;
  const beforeRow = atIndex > 0 ? history[atIndex - 1] : null;
  const structure = tradingStructure({
    before: beforeRow ? beforeRow.metrics as Metrics : null, at: atRow ? atRow.metrics as Metrics : null, now: token.metrics,
    moveAt: atRow ? moveAt : null, trades, complete: !!window?.complete,
    pools: atRow ? { before: (beforeRow?.metrics as Metrics | undefined)?.pool ?? null, at: (atRow.metrics as Metrics).pool ?? null, now: token.pool } : undefined,
    seed, state: focusAt ? undefined : token.state, asOf: info.asOf,
  });

  // Where each piece of evidence comes from, said by the server so the page never reads two sources as one set.
  const times = trades.map((trade) => Date.parse(trade.at));
  const sampleWindow = trades.length ? { count: trades.length, from: new Date(Math.min(...times)).toISOString(), to: new Date(Math.max(...times)).toISOString() } : null;
  const sources = {
    snapshotAt: info.asOf, readAt, archived, kept: keptUsed,
    trades: sampleWindow && { ...sampleWindow, source: window?.source ?? 'sample', complete: !!window?.complete, windowFrom: window?.from ?? null },
    text: [
      say('SRC_SNAPSHOT', 'autopsy_source', { at: slot.time(info.asOf) }, seed),
      keptUsed
        ? say('SRC_KEPT', 'autopsy_source', { read_at: slot.time(readAt), n: slot.count(sampleWindow?.count), from: slot.time(sampleWindow?.from), to: slot.time(sampleWindow?.to), at: slot.time(info.asOf) }, seed)
        : archived
        ? say('SRC_ARCHIVED', 'autopsy_source', { at: slot.time(info.asOf) }, seed)
        : say('SRC_LIVE', 'autopsy_source', { read_at: slot.time(readAt), n: slot.count(sampleWindow?.count), from: slot.time(sampleWindow?.from), to: slot.time(sampleWindow?.to) }, seed),
      trades.length && score !== token.score
        ? say(keptUsed ? 'SRC_SCORE_DIFF_KEPT' : 'SRC_SCORE_DIFF', 'autopsy_source', { stored: slot.count(token.score), sample: slot.count(score), total: slot.count(methodology.signalCount) }, seed)
        : null,
    ].filter((line): line is string => !!line),
  };

  const margins = stateMargins({
    state: token.state, metrics: token.metrics, score: token.score, seed,
    // The classifier's reserve base: the highest stored reserve of the window before this reading, or the previous reading.
    reserveHigh: reserveBaseOf(history.map((row) => ({ asOf: row.asOf, reserveUsd: (row.metrics as Metrics).reserveUsd })), until),
  });
  const event = focus ? eventRecord(mint, focus, await snapshotVersion(new Date(focus.at)), seed) : null;
  const revisit = revisitRead({
    state: token.state, latest: !archived, asOf: latest?.asOf.toISOString() ?? null,
    archivedNextAt: archived ? allHistory.find((row) => row.asOf > until)?.asOf.toISOString() : undefined,
    check: durability.move?.check ?? null, margins, seed,
  });

  const pools = poolActivity({ pools: poolInputs, moveAt: atRow ? moveAt : null, now: keptUsed ? Date.parse(readAt!) : archived ? until.getTime() : Date.now(), seed, archived: archived && !keptUsed });
  const questions = moveQuestions({
    moveAt: atRow ? moveAt : null,
    readings: history.map((row) => ({ at: row.asOf.toISOString(), metrics: row.metrics as Metrics })),
    pools, sample: structure.sample, pool: structure.pool, liquidity: { events: liquidity, read: liquidityRead },
    durability, revisit, state: token.state, archived, seed,
  });

  const goldenRead = goldenHistory(history.map((row) => ({ asOf: row.asOf, state: row.state as State, score: row.score, metrics: row.metrics as Metrics })), seed);
  const answer = answerCards({
    ticker: token.symbol || token.mint.slice(0, 6), state: token.state, code: token.code, reason: token.why, metrics: token.metrics,
    signals: storedSignals, score: token.score, sampleScore: trades.length ? score : null,
    durability, baseTally, margins, questions, pools, structure, golden: goldenRead,
    exit: { level: exit.level, share: exit.shareOfReserve, before: exit.trend?.before.level ?? null, probe: probeExit(token.metrics.reserveUsd).level },
    reserveBefore: (earlierAt?.metrics as Metrics | undefined)?.reserveUsd ?? null,
    seed,
  });

  // Liquidity Flow, docs/METHODOLOGY.md#liquidity-flow: the stored reading nearest `liquidityFlow.hours` before this one.
  const flowTarget = until.getTime() - methodology.liquidityFlow.hours * 3600000;
  const flowThen = history.filter((row) => row.asOf < until)
    .sort((a, b) => Math.abs(a.asOf.getTime() - flowTarget) - Math.abs(b.asOf.getTime() - flowTarget))[0];
  const flow = liquidityFlow(token, flowThen && snapshot && flowWindowOk(until, flowThen.asOf)
    ? { pool: token.pool, dex: token.dex, metrics: flowThen.metrics as Metrics, asOf: flowThen.asOf } : null, until, `${mint}|${until.toISOString()}|liquidity`);

  const traderRead = topTraders({ trades, holders: topHolders ? topHolders.data?.attributes?.holders ?? [] : null, read: window, seed, reserveUsd: reserve });
  const who = whoTrades({ trades, reserveUsd: reserve, complete: !!window?.complete && window.source === 'window', seed });
  // What came next: each observed token's first reading in this state against its reading a day later, over stored history.
  const outcomeAt = until.getTime() - methodology.strip.outcomeHours * 3600000;
  const selfThen = history.filter((row) => Math.abs(row.asOf.getTime() - outcomeAt) <= methodology.strip.outcomeToleranceHours * 3600000)
    .sort((a, b) => Math.abs(a.asOf.getTime() - outcomeAt) - Math.abs(b.asOf.getTime() - outcomeAt))[0];
  const outcomePairs = snapshot ? await optionalEvidence(stateOutcomes(until), null) : [];
  const outcome = stateOutcome({
    state: token.state, pairs: outcomePairs,
    self: (selfThen?.state as State | undefined) ?? null, seed, reserveUsd: reserve,
  });
  answer.liquidity = liquidityAnswer({
    ticker: token.symbol || token.mint.slice(0, 6), flow, metrics: token.metrics,
    removedEvent: questions?.rows.find((row) => row.key === 'reserve')?.code === 'ASK_RES_REMOVED',
    probe: probeExit(token.metrics.reserveUsd).level, traders: traderRead, seed,
  });

  return {
    meta: info,
    who,
    outcome,
    reads: fourReads({ state: token.state, metrics: token.metrics, liquidity: flow, durability: durability.level },
      outcomePairs ? { hours: methodology.strip.outcomeHours, since: null, rows: outcomePairs } : null),
    depth: poolDepth({ token, pools: pools.pools, holderUsd: exit.holderValueUsd, seed }),
    category: categoryMap({ token, rows: rows.length ? rows : [token], seed }),
    answer,
    liquidityFlow: flow,
    questions,
    story,
    durability,
    structure,
    margins,
    poolActivity: pools,
    event,
    revisit,
    sources,
    pin: pinOf({ moveAt: pinnedMove ?? null, snapshot: snapshot ?? null, latest: latest ?? null, moves, later, seed }),
    sample: trades.length ? { signals, score } : null,
    goldenHistory: goldenRead,
    golden: goldenStage(token, seed, token.state === 'Golden' ? token.changedAt : null),
    watch: watchLens,
    token: { ...token, signals: storedSignals },
    snapshotScore: token.score,
    info: {
      description: details?.description ?? null, holders: details?.holders?.count ?? null, top10Share: top10,
      gtScore: details?.gtScore ?? null, websites: details?.websites ?? [],
      coingeckoId: attributes?.coingecko_coin_id ?? details?.coingeckoId ?? null,
    },
    priceChange7d,
    marketCapChange7d: priceChange7d,
    reserveChange: firstReserve?.reserveUsd && reserve ? reserve / firstReserve.reserveUsd - 1 : null,
    volumeChange: volume.change,
    volumePrior24h: volume.prior,
    holdersChange: holderCounts.change24h,
    holdersChange6h: holderCounts.change6h,
    holdersHistory: holderCounts.points,
    timeline,
    lastMove: focus,
    read: tokenRead({ token, exit, lastMove: focus, pinned: !!pinned, asOf: info.asOf }),
    glossary: stateGlossary(seed),
    candles,
    reserveHistory: history.filter((row) => (row.metrics as Metrics).reserveUsd != null)
      .map((row) => ({ t: row.asOf.getTime(), reserve: (row.metrics as Metrics).reserveUsd! })),
    trades: {
      window: window?.source === 'window' ? (window.complete ? 'every listed trade of the window' : 'trade window, page limit reached') : 'latest trades sample',
      count: trades.length, sample: trades.slice(0, 50),
    },
    traders: traderRead,
    repeating: repeat,
    wallets: { top: wallets.top.slice(0, 5).map(({ wallet, volume, share, trades: count }) => ({ wallet, volume, share, trades: count })), top5Share: wallets.top5Share, top5Volume: wallets.top5Volume },
    liquidity,
    liquiditySource: liquidityRead ? 'coingecko' : 'snapshots',
    exit,
    narrative: { why },
    evidence,
    summary: [
      { title: `Why it's ${token.state}:`, text: join([token.why, hits.length && score !== token.score
        ? say('AUTOPSY_SAMPLE', 'autopsy_why', { ...constants, sample_n: slot.count(trades.length), score: slot.count(score) }, `${seed}|summary`) : null]) },
      { title: `Risk: ${{ Unknown: 'Unknown', Low: 'High', Medium: 'Medium', High: 'Low' }[level]}.`, text: join([exit.headline, exit.text]) },
      { title: 'Outlook:', text: watch(token, storedSignals, seed) },
      ...(watchLens ? [
        { title: watchLens.grade ? `Watch grade: ${watchLens.grade}.` : 'Watchlist:', text: watchLens.reason },
        { title: 'What stands out:', text: watchLens.interest },
      ] : []),
    ],
  };
}

/**
 * The event this page explains, as recorded: the move, its reason and the methodology version that classified the
 * snapshot it was recorded at. A later view may see more of what came after; the event itself stays the same.
 */
export function eventRecord(mint: string, move: Transition, version: string | null, seed: string): NonNullable<Autopsy['event']> {
  const slots = { version: slot.text(version), current: slot.text(methodology.version), at: slot.time(move.at) };
  const code = !version ? 'EVENT_VERSION_UNKNOWN' : version === methodology.version ? 'EVENT_VERSION' : 'EVENT_VERSION_OLD';
  return {
    key: `${mint}|${move.at}`, from: move.from, to: move.to, at: move.at, reason: move.reason, version, current: methodology.version,
    text: [say(code, 'autopsy_event', slots, `${seed}|event`)].filter((line): line is string => !!line),
  };
}

// Snapshots are taken on this interval (server/index.ts); the next one is due about this long after the newest.
const snapshotMinutes = Number(process.env.SNAPSHOT_INTERVAL_MINUTES ?? 15);

/**
 * The next stored observation after an archived view, or the next scheduled snapshot on the live view.
 */
export function revisitRead({ state, latest, asOf, archivedNextAt, check, margins, seed }: {
  state: State; latest: boolean; asOf: string | null; archivedNextAt?: string; check: string | null; margins: { rows: { label: string; value: string; cutoff: string; nearest: boolean }[] }; seed: string;
}): NonNullable<Autopsy['revisit']> {
  const seedKey = `${seed}|revisit`;
  if (!latest) {
    const text = say(archivedNextAt ? 'REVISIT_ARCHIVED' : 'REVISIT_ARCHIVED_GAP', 'autopsy_revisit', { next_at: slot.time(archivedNextAt) }, seedKey);
    return { nextAt: archivedNextAt ?? null, rule: null, text: text ? [text] : [] };
  }
  const scheduled = !!asOf && Number.isFinite(snapshotMinutes) && snapshotMinutes > 0;
  const nextAt = scheduled ? new Date(Date.parse(asOf) + snapshotMinutes * 60000).toISOString() : null;
  const code = !nextAt ? 'REVISIT_UNSCHEDULED' : check === 'pending' ? 'REVISIT_PENDING' : 'REVISIT_NEXT';
  const rule = margins.rows.find((row) => row.nearest) ?? null;
  const text = [
    say(code, 'autopsy_revisit', { next_at: slot.time(nextAt) }, seedKey),
    rule ? say('REVISIT_RULE', 'autopsy_revisit', {
      state: slot.text(state), rule: slot.text(rule.label.replace(/,.*$/, '')), value: slot.text(rule.value), cutoff: slot.text(rule.cutoff),
    }, `${seed}|revisit`) : null,
  ].filter((line): line is string => !!line);
  return { nextAt, rule: rule && { label: rule.label, value: rule.value, cutoff: rule.cutoff }, text };
}

/** Light chart for the Screener side panel: hourly candles for 48h and reserve history from snapshots. */
export async function tokenChart(mint: string, pool: string) {
  const [candles, history] = await Promise.all([candlesOf(pool, 1, 48).catch(() => [] as Candle[]), tokenHistory(mint)]);
  return {
    candles,
    reserveHistory: history.filter((row) => (row.metrics as Metrics).reserveUsd != null && row.asOf.getTime() >= Date.now() - 48 * 3600000)
      .map((row) => ({ t: row.asOf.getTime(), reserve: (row.metrics as Metrics).reserveUsd! })),
  };
}

/**
 * Pool depth and category map of one token without the rest of Token Autopsy, for the Token Screener side panel:
 * the snapshot row, CoinGecko's pools of the mint (no candles) and the snapshot's tokens of its category.
 * docs/METHODOLOGY.md#depth-and-category.
 */
export async function tokenDepth(mint: string, snapshotId?: number): Promise<TokenDepth | null> {
  let snapshot = await latestSnapshot();
  const latest = snapshot?.id;
  if (snapshotId !== undefined && snapshotId !== latest) [snapshot] = await snapshotHistory(snapshotId);
  if (!snapshot) return null;
  const rows = await rowsOf(snapshot.id, snapshot.asOf);
  const found = rows.find((row) => row.mint === mint);
  if (!found) return null;
  // The sector as Token Autopsy reads it: CoinGecko categories stored with the token fill an Unclassified row.
  const token = { ...found };
  const [stored] = await (await db()).select().from(tokens).where(eq(tokens.mint, mint));
  const live = (stored?.info as { categories?: string[] } | null)?.categories ? null
    : await optionalEvidence(cg(`${solana}/tokens/${mint}/info`, {}, 6 * 3600000), null) as { data?: { attributes?: { categories?: string[] } } } | null;
  const categories = (stored?.info as { categories?: string[] } | null)?.categories ?? live?.data?.attributes?.categories;
  if (categories && token.sector === 'Unclassified') token.sector = sectorOf(categories, token.launchpad);
  const seed = `${mint}|${snapshot.asOf.toISOString()}`;
  const pools = snapshot.id === latest ? await optionalEvidence(poolSet(mint, token.pool, false), [] as PoolInput[]) : [];
  return {
    mint, asOf: snapshot.asOf.toISOString(),
    depth: poolDepth({ token, pools, holderUsd: null, seed }),
    category: categoryMap({ token, rows, seed }),
  };
}
