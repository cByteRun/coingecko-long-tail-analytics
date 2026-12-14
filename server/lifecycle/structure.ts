import { methodology as m } from '../../shared/methodology.ts';
import type { Metrics, StructureRead, StructureWindow, Trade } from '../../shared/types.ts';
import { format, say, slot, type Slot } from '../copy/render.ts';

/**
 * Trading structure around a move, docs/METHODOLOGY.md#trading-structure. Two layers:
 * 1. Pool structure at the observation before the move, at it and now, from stored CoinGecko metrics: always comparable.
 * 2. The CoinGecko trade sample split at the move time, when the sample reaches back before it: who made the volume.
 * Both describe observed trading. Neither names a participant's role or intent.
 */

const ratio = (a: number | null | undefined, b: number | null | undefined) => (a != null && b != null && b > 0 ? a / b : null);

/** Structure measures of one observation, each with its slot kind. */
export const measures: { key: string; label: string; value: (x: Metrics) => number | null; slot: (v: number | null) => Slot | null }[] = [
  // 1h windows show what changed between snapshots minutes apart; 24h windows overlap almost fully between them.
  // An hour's volume is usually a small part of the reserve, so it reads as a percentage rather than a multiple.
  { key: 'turnover1h', label: 'Volume ÷ reserve, 1h', value: (x) => ratio(x.volume.h1, x.reserveUsd), slot: slot.pct },
  { key: 'perWallet1h', label: 'Trades per wallet, 1h', value: (x) => ratio(x.trades.h1, x.wallets.h1), slot: slot.num },
  { key: 'recent1h', label: 'Wallets of the last 1h ÷ 24h', value: (x) => ratio(x.wallets.h1, x.wallets.h24), slot: slot.pct },
  { key: 'turnover', label: 'Volume ÷ reserve, 24h', value: (x) => ratio(x.volume.h24, x.reserveUsd), slot: slot.x },
  { key: 'perWallet', label: 'Trades per wallet, 24h', value: (x) => ratio(x.trades.h24, x.wallets.h24), slot: slot.num },
  { key: 'tradeSize', label: 'Average trade, 24h', value: (x) => ratio(x.volume.h24, x.trades.h24), slot: slot.usd },
  { key: 'buyers', label: 'Buyers per seller, 24h', value: (x) => ratio(x.buyers24h, x.sellers24h), slot: slot.x },
  { key: 'recent', label: 'Wallets of the last 6h ÷ 24h', value: (x) => ratio(x.wallets.h6, x.wallets.h24), slot: slot.pct },
];

const shown = (value: Slot | null) => (value ? format(value) : null);

/** A change worth naming: at least `structure.changeMin` relative to the earlier value. */
const notable = (from: number | null, to: number | null) => from != null && to != null && from > 0 && Math.abs(to / from - 1) >= m.structure.changeMin;

/** Stats of one trade window: concentration, two-sided wallets, one-way repeat wallets, and example transactions. */
export function windowStats(label: StructureWindow['label'], trades: Trade[]): StructureWindow | null {
  if (!trades.length) return null;
  const byWallet = new Map<string, { usd: number; buys: number; sells: number; biggest: Trade }>();
  for (const trade of trades) {
    const row = byWallet.get(trade.wallet) ?? { usd: 0, buys: 0, sells: 0, biggest: trade };
    row.usd += trade.usd;
    row[trade.kind === 'buy' ? 'buys' : 'sells']++;
    if (trade.usd > row.biggest.usd) row.biggest = trade;
    byWallet.set(trade.wallet, row);
  }
  const total = trades.reduce((sum, trade) => sum + trade.usd, 0);
  const wallets = [...byWallet].sort((a, b) => b[1].usd - a[1].usd);
  const top5 = wallets.slice(0, 5).reduce((sum, [, row]) => sum + row.usd, 0);
  const twoSided = wallets.filter(([, row]) => row.buys > 0 && row.sells > 0);
  const oneWay = wallets.filter(([, row]) => (row.buys === 0 || row.sells === 0) && row.buys + row.sells >= m.structure.oneWayTrades);
  const times = trades.map((trade) => Date.parse(trade.at));
  const example = (kind: StructureWindow['examples'][number]['kind'], entry: [string, { biggest: Trade }] | undefined) =>
    entry ? [{ kind, tx: entry[1].biggest.tx, usd: entry[1].biggest.usd, wallet: entry[0], side: entry[1].biggest.kind }] : [];
  return {
    label, from: new Date(Math.min(...times)).toISOString(), to: new Date(Math.max(...times)).toISOString(),
    trades: trades.length, wallets: byWallet.size, volumeUsd: total,
    top5Share: total > 0 ? top5 / total : null,
    twoSidedWallets: twoSided.length, twoSidedShare: total > 0 ? twoSided.reduce((sum, [, row]) => sum + row.usd, 0) / total : null,
    oneWayWallets: oneWay.length, oneWayShare: total > 0 ? oneWay.reduce((sum, [, row]) => sum + row.usd, 0) / total : null,
    // One transaction is shown once, under the first kind it belongs to.
    examples: [...example('Busiest wallet', wallets[0]), ...example('Two-sided wallet', twoSided[0]), ...example('One-way repeat wallet', oneWay[0])]
      .filter((entry, index, all) => all.findIndex((other) => other.tx === entry.tx) === index),
  };
}

export function tradingStructure({ before, at, now, moveAt, trades, complete = false, pools, seed, state, asOf }: {
  /** The current state and its snapshot time, named when no move is recorded. */
  state?: string; asOf?: string | null;
  before: Metrics | null; at: Metrics | null; now: Metrics;
  /** Main pool of each reading; stored readings before v0.11 have none. */
  pools?: { before: string | null; at: string | null; now: string | null };
  /** Time of the last move, or null without one. */
  moveAt: string | null;
  /** The CoinGecko trades read, any order. */
  trades: Trade[];
  /** True when `trades` holds every trade of its time window (`trades/range` read to its end). */
  complete?: boolean;
  seed: string;
}): StructureRead {
  const rows = measures.map(({ key, label, value, slot: kind }) => {
    const b = before ? value(before) : null;
    const a = at ? value(at) : null;
    const n = value(now);
    const [sb, sa, sn] = [shown(kind(b)), shown(kind(a)), shown(kind(n))];
    // A change too small to show in the printed value is not named: the reader could not see it.
    return { key, label, before: sb, at: sa, now: sn ?? '—', changed: notable(b, a) && sb !== sa, since: notable(a, n) && sa !== sn, raw: { b, a, n, kind } };
  });
  const text: string[] = [];
  /** Index of the line on who traded (the trade sample), for the verdict's Who traded line. */
  let composition = -1;
  // A different main pool between two stored readings is named first: the comparison then spans two pools.
  const named = pools ? [pools.before, pools.at, pools.now].filter((pool): pool is string => !!pool) : [];
  const poolChanged = new Set(named).size > 1;
  if (pools && poolChanged) {
    const from = named[0];
    const to = named.find((pool) => pool !== from)!;
    const line = say('STRUCT_POOL_CHANGED', 'autopsy_structure', { from_pool: slot.text(`${from.slice(0, 4)}…${from.slice(-4)}`), to_pool: slot.text(`${to.slice(0, 4)}…${to.slice(-4)}`) }, seed);
    if (line) text.push(line);
  }
  const atMove = rows.filter((row) => row.changed).sort((x, y) => Math.abs(Math.log(y.raw.a! / y.raw.b!)) - Math.abs(Math.log(x.raw.a! / x.raw.b!)));
  for (const row of atMove.slice(0, 2)) {
    const line = say('STRUCT_AT_MOVE', 'autopsy_structure', { label: slot.text(row.label.toLowerCase()), before: row.raw.kind(row.raw.b), at: row.raw.kind(row.raw.a) }, seed);
    if (line) text.push(line);
  }
  if (before && at && !atMove.length) {
    const line = say('STRUCT_STEADY', 'autopsy_structure', { change: slot.pct(m.structure.changeMin) }, seed);
    if (line) text.push(line);
  }
  const since = rows.filter((row) => row.since).sort((x, y) => Math.abs(Math.log(y.raw.n! / y.raw.a!)) - Math.abs(Math.log(x.raw.n! / x.raw.a!)))[0];
  if (since) {
    const line = say('STRUCT_SINCE', 'autopsy_structure', { label: slot.text(since.label.toLowerCase()), at: since.raw.kind(since.raw.a), now: since.raw.kind(since.raw.n) }, seed);
    if (line) text.push(line);
  }

  // Trade sample: split at the move when it reaches back before it by at least `windowMinTrades` trades.
  const move = moveAt ? Date.parse(moveAt) : null;
  const earlier = move == null ? [] : trades.filter((trade) => Date.parse(trade.at) < move);
  const later = move == null ? trades : trades.filter((trade) => Date.parse(trade.at) >= move);
  const split = move != null && earlier.length >= m.structure.windowMinTrades && later.length >= m.structure.windowMinTrades;
  // Shown split from `windowMinTrades`, compared only from `compareMinTrades` a side: the busiest wallets' share of a
  // small sample is high by count alone, so a change between a large and a small side is not a change in who traded.
  const comparable = split && Math.min(earlier.length, later.length) >= m.structure.compareMinTrades;
  // A split too thin to compare is read as one window, so no bar shows the small side's share as a change.
  const windows = (comparable
    ? [windowStats('Before move', earlier), windowStats('After move', later)]
    : [windowStats('Sample', trades)]).filter((w): w is StructureWindow => !!w);
  const coverage: StructureRead['sample']['coverage'] = !trades.length ? 'none' : comparable ? 'split' : split ? 'thin' : move == null ? 'sample' : 'after';
  let brief: string | null = null;
  let shifted = false;
  if (split && !comparable) {
    const counts = { n_before: slot.count(earlier.length), n_after: slot.count(later.length), min: slot.count(m.structure.compareMinTrades) };
    brief = say('STRUCT_BRIEF_THIN', 'autopsy_structure', counts, seed) || null;
    composition = text.length;
    const line = say('COV_STRUCT_THIN', 'autopsy_structure', counts, seed);
    if (line) text.push(line);
  } else if (split) {
    const [b, a] = windows;
    shifted = !!b.top5Share && a.top5Share != null && Math.abs(a.top5Share / b.top5Share - 1) >= m.structure.changeMin;
    brief = say('STRUCT_BRIEF_SPLIT', 'autopsy_structure', { top_before: slot.pct(b.top5Share), top_after: slot.pct(a.top5Share), n_before: slot.count(b.trades), n_after: slot.count(a.trades) }, seed) || null;
    composition = text.length;
    const line = say('STRUCT_SAMPLE_SPLIT', 'autopsy_structure', {
      top_before: slot.pct(b.top5Share), top_after: slot.pct(a.top5Share), two_before: slot.pct(b.twoSidedShare), two_after: slot.pct(a.twoSidedShare),
      n_before: slot.count(b.trades), n_after: slot.count(a.trades),
    }, seed);
    if (line) text.push(line);
  } else if (windows[0]) {
    const w = windows[0];
    brief = say('STRUCT_BRIEF', 'autopsy_structure', { top: slot.pct(w.top5Share), n: slot.count(w.trades) }, seed) || null;
    composition = text.length;
    const line = say(coverage === 'after' ? 'COV_STRUCT_AFTER' : complete ? 'STRUCT_WINDOW' : 'STRUCT_SAMPLE', 'autopsy_structure', {
      n: slot.count(w.trades), from: slot.time(w.from), to: slot.time(w.to), top: slot.pct(w.top5Share), two: slot.pct(w.twoSidedShare),
      min: slot.count(m.structure.windowMinTrades),
    }, seed);
    if (line) text.push(line);
  } else {
    composition = text.length;
    const line = say('COV_STRUCT_NO_SAMPLE', 'autopsy_structure', {}, seed);
    if (line) text.push(line);
  }
  const last = windows.at(-1);
  if (last && last.oneWayWallets > 0) {
    const line = say('STRUCT_ONE_WAY', 'autopsy_structure', {
      wallets: slot.count(last.oneWayWallets), min: slot.count(m.structure.oneWayTrades), share: slot.pct(last.oneWayShare), window: slot.text(last.label.toLowerCase()),
    }, seed);
    if (line) text.push(line);
  }
  return {
    rows: rows.map(({ key, label, before: b, at: a, now: n, changed, since: s }) => ({ key, label, before: b, at: a, now: n, changed, since: s })),
    sample: { coverage, moveAt, windows, comparable, ...(move != null ? { sides: { before: earlier.length, after: later.length } } : {}) },
    // The line for the first block when trading evidence changes how to read the move: the main pool changed, a pool
    // measure changed at the move, or the busiest wallets' share shifted between two comparable samples. Else null.
    material: poolChanged ? text[0] ?? null : shifted ? brief : atMove.length ? text[0] ?? null : null,
    materialSource: poolChanged || (!shifted && atMove.length) ? 'snapshot' : shifted ? 'trades' : null,
    lead: composition >= 0 && composition < text.length ? text[composition] : null,
    note: !moveAt && state ? say('COV_STRUCT_NO_MOVE', 'autopsy_structure', { state: slot.text(state), at: slot.time(asOf) }, seed) : null,
    brief: brief ?? (composition >= 0 && composition < text.length ? text[composition] : null),
    ...(pools ? { pool: { ...pools, changed: poolChanged } } : {}),
    text,
  };
}
