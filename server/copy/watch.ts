import { methodology as m } from '../../shared/methodology.ts';
import type { GoldenStage, ResearchReport, Signal, StandoutKey, TokenLens, TokenRow, WatchGrade, WatchLens, WatchRow } from '../../shared/types.ts';
import { probeExit } from '../exit.ts';
import { entryHolds, goldenChecksOf, goldenHold, goldenKeys } from '../lifecycle/flow.ts';
import { constants, goldenSlots, rates } from './narratives.ts';
import { join, say, slot, type Slot, type Slots } from './render.ts';

const hourMs = 3600000;
const ageDays = (row: TokenRow, now: number) => (row.poolCreatedAt ? (now - Date.parse(row.poolCreatedAt)) / (24 * hourMs) : null);
const ageHours = (row: TokenRow, now: number) => (row.poolCreatedAt ? (now - Date.parse(row.poolCreatedAt)) / hourMs : null);

/** Buyers per seller in 24h; null when either count is missing or no one sold. */
export const buyerRatio = (row: TokenRow) => {
  const { buyers24h: buyers, sellers24h: sellers } = row.metrics;
  return buyers != null && sellers != null && sellers > 0 ? buyers / sellers : null;
};

/** The watchlist rule: Reviving, or Alive with at most `watchScore` Zombie signals. */
export const watchable = (row: TokenRow) => row.state === 'Reviving' || row.state === 'Golden' || (row.state === 'Alive' && row.score <= m.watchScore);

/** Each Golden check, met or not. Missing inputs never meet a check. */
export function goldenChecks(row: Pick<TokenRow, 'score' | 'metrics'>) {
  return goldenChecksOf(row.score, row.metrics).checks;
}

/** Grade of a watchable token: Golden is the Golden state, a setup confirmed at the next snapshot; otherwise the state names the grade. */
export function watchGrade(row: TokenRow): WatchGrade {
  if (row.state === 'Golden') return 'Golden';
  return row.state === 'Reviving' ? 'Revival' : 'Clean';
}

/** Slots for a Golden check line or stage: snapshot values, methodology constants and the Golden evidence. */
function checkSlots(row: Pick<TokenRow, 'score' | 'metrics'>): Slots {
  const probe = probeExit(row.metrics.reserveUsd);
  return {
    ...constants, ...goldenSlots(row.metrics),
    score: slot.count(row.score), reserve_usd: slot.usd(row.metrics.reserveUsd), probe_share: slot.pct(probe.share),
  };
}

/** The six Golden checks with this token's values; a check without its input is `missing`. */
export function goldenCheckLines(row: Pick<TokenRow, 'score' | 'metrics' | 'mint'>, seed: string): WatchLens['checks'] {
  const { checks, missing } = goldenChecksOf(row.score, row.metrics);
  const slots = checkSlots(row);
  return goldenKeys.map((key) => ({
    key, met: checks[key], ...(missing.has(key) ? { missing: true } : {}),
    text: say(`WATCH_CHECK_${key.toUpperCase()}`, 'watch_check', missing.has(key) ? { ...constants } : slots, seed) ?? '',
  }));
}

/** Check names for a sentence, lower case except Zombie. */
const checkNames = (keys: string[], seed: string) => keys.map((key) => say(`WATCH_CHECK_${key.toUpperCase()}`, 'watch_condition', {}, seed))
  .filter((name): name is string => !!name).map((name) => name.replace(/^(?!Zombie)\w/, (letter) => letter.toLowerCase()));
const listOf = (names: string[]) => names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] ?? null;

/**
 * Where a token stands on the way to Golden, docs/METHODOLOGY.md#golden-setup-and-confirmation: confirmed, a setup
 * waiting for the next snapshot, a setup or Golden that did not hold, or a candidate with the checks it misses.
 * Null for a token that fails the cheap checks and was never a setup.
 */
export function goldenStage(row: TokenRow, seed: string, since?: string | null): GoldenStage | null {
  const lines = goldenCheckLines(row, seed);
  const met = lines.filter((line) => line.met).length;
  const g = row.metrics.golden;
  const held = goldenHold(row.metrics);
  const stage: GoldenStage['stage'] | null = row.state === 'Golden' ? 'confirmed' : row.code === 'STATE_ALIVE_GOLDEN_SETUP' ? 'setup'
    : row.code === 'STATE_ALIVE_GOLDEN_LOST' ? 'lost' : g ? 'candidate' : null;
  if (!stage) return null;
  const base = checkSlots(row);
  const gate = lines.filter((line) => (line.key === 'signals' || line.key === 'exit') && !line.met).map((line) => line.key);
  const failed = stage === 'lost' ? [...gate, ...held.failed].map((key) => say(`GFAIL_${key.toUpperCase()}`, 'golden_fail', base, '')).filter(Boolean) : [];
  const slots: Slots = {
    ...base, conditions: slot.count(lines.length), met: slot.count(met), since: slot.time(since ?? null),
    was: slot.text(row.previousState === 'Golden' ? 'Golden' : 'The Golden setup'),
    failed: slot.text(failed.join('; ')),
    missing: slot.text(listOf(checkNames(lines.filter((line) => !line.met && !line.missing).map((line) => line.key), seed))),
    unread: slot.text(listOf(checkNames(lines.filter((line) => line.missing).map((line) => line.key), seed))),
  };
  const text = say(`GSTAGE_${stage.toUpperCase()}`, 'golden_stage', slots, seed) ?? '';
  return {
    stage, text, checks: lines, met, of: lines.length, setupAt: g?.setupAt ?? null, readAt: g?.readAt ?? null,
    entries: g ? { held: g.entries.filter(entryHolds).length, of: g.entries.length, list: g.entries } : null,
    hold: stage === 'confirmed' || stage === 'lost' ? { ok: held.ok, reserveChange: g?.reserveChange ?? null } : null,
  };
}

/** Count every eligible candidate before the display limit is applied. */
export function watchCoverage(trending: TokenRow[], asOf: Date): ResearchReport['watchCoverage'] {
  const candidates = trending.filter(watchable);
  if (!candidates.length) return undefined;
  const exitHigh = candidates.map(goldenChecks).filter(({ exit }) => exit).length;
  const golden = candidates.filter((row) => row.state === 'Golden').length;
  return {
    candidates: candidates.length, exitHigh, golden,
    text: say('WATCH_COVERAGE', 'watch_coverage', {
      ...constants, candidates: slot.count(candidates.length), exit_count: slot.count(exitHigh), golden_count: slot.count(golden),
    }, asOf.toISOString()) ?? '',
  };
}

const gradeOrder: Record<WatchGrade, number> = { Golden: 0, Revival: 1, Clean: 2 };

/** The edition's tokens to watch: watchable trending tokens, Golden first, then by 24h price change. */
export function pickWatch(trending: TokenRow[]) {
  return trending.filter(watchable)
    .map((row) => ({ row, grade: watchGrade(row) }))
    .sort((a, b) => gradeOrder[a.grade] - gradeOrder[b.grade]
      || (b.row.metrics.priceChange24h ?? -Infinity) - (a.row.metrics.priceChange24h ?? -Infinity))
    .slice(0, m.watch.rows)
    .map(({ row }) => row);
}

/** Measures a token is ranked on within its edition. `fresh` skips pools younger than `expansionAgeHours`, where every wallet is recent. */
export const measures: { key: StandoutKey; value: (row: TokenRow, now: number) => number | null }[] = [
  { key: 'wallets', value: (row) => row.metrics.wallets.h24 },
  { key: 'volume', value: (row) => row.metrics.volume.h24 },
  { key: 'reserve', value: (row) => row.metrics.reserveUsd },
  { key: 'move', value: (row) => row.metrics.priceChange24h },
  { key: 'fresh', value: (row, now) => ((ageHours(row, now) ?? 0) >= m.expansionAgeHours ? rates(row.metrics).walletShare : null) },
  { key: 'buyers', value: buyerRatio },
  { key: 'age', value: ageDays },
];

/** Rank 1 is the largest value. Tokens without a value are left out of `of`. */
export function rankOf(value: number | null, peers: (number | null)[]) {
  const known = peers.filter((peer): peer is number => peer != null && Number.isFinite(peer));
  if (value == null || !Number.isFinite(value) || !known.length) return null;
  return { rank: 1 + known.filter((peer) => peer > value).length, of: known.length };
}

/** A rank stands out when it falls within the top `standoutShare` of the ranked tokens. */
export const standsOut = ({ rank, of }: { rank: number; of: number }) => rank <= Math.max(1, Math.floor(of * m.watch.standoutShare));

function standoutSlots(key: StandoutKey, row: TokenRow, value: number): Slots {
  switch (key) {
    case 'wallets': return { wallets_24h: slot.count(value) };
    case 'volume': return { volume_usd: slot.usd(value) };
    case 'reserve': return { reserve_usd: slot.usd(value) };
    case 'move': return { change: slot.change(value / 100) };
    case 'fresh': return { share: slot.pct(value) };
    case 'buyers': return { ratio: slot.num(value) };
    case 'age': return { age_days: slot.count(Math.floor(value)) };
  }
}

const code = (key: StandoutKey) => `STAND_${key.toUpperCase()}`;

/** Why to watch and what makes the token interesting, from one snapshot. `peers` are the edition's trending tokens. */
export function watchLens(row: TokenRow, peers: TokenRow[], asOf: Date): WatchLens {
  const now = asOf.getTime();
  const seed = `${row.mint}|${asOf.toISOString()}`;
  const probe = probeExit(row.metrics.reserveUsd);
  const { buyers24h: buyers, sellers24h: sellers, wallets } = row.metrics;
  const fired = row.signals.filter((signal) => signal.hit).map((signal) => signal.label.toLowerCase());
  const base: Slots = {
    ...constants,
    score: slot.count(row.score),
    wallets_24h: slot.count(wallets.h24),
    buyers: slot.count(buyers), sellers: slot.count(sellers),
    probe_share: slot.pct(probe.share), reserve_usd: slot.usd(row.metrics.reserveUsd),
    level: probe.level === 'Unknown' ? null : slot.text(probe.level),
  };
  const checks = goldenCheckLines(row, seed);
  const grade = watchGrade(row);
  const { rateRatio, walletShare, quietEarlier } = rates(row.metrics);
  const lead = grade === 'Golden' ? say('WATCH_GOLDEN', 'watch_reason', { ...base, ...checkSlots(row), conditions: slot.count(checks.length) }, seed)
    : grade === 'Revival' ? say('WATCH_REVIVAL', 'watch_reason', {
      rate_ratio: slot.x(rateRatio), wallet_share: slot.pct(walletShare), volume_6h_quiet: slot.usd(quietEarlier ? row.metrics.volume.h6 : null),
    }, seed)
      : say('WATCH_CLEAN', 'watch_reason', { ...base, fired: slot.text(fired.join(', ')) }, seed);
  const missed = checks.filter((check) => !check.met);
  // say() capitalizes the first letter; inside the list only the Zombie name keeps its capital.
  const missing = checkNames(missed.map((check) => check.key), seed);
  const gap = grade === 'Golden' || !missing.length ? null : say('WATCH_GAP', 'watch_reason', {
    missed: slot.count(missed.length), conditions: slot.count(checks.length), missing: slot.text(listOf(missing)),
  }, seed);

  const ranked = measures.map(({ key, value }) => {
    const own = value(row, now);
    const place = rankOf(own, peers.map((peer) => value(peer, now)));
    return place && own != null ? { key, own, ...place } : null;
  }).filter((entry): entry is NonNullable<typeof entry> => entry != null);
  const all = ranked.filter(standsOut).sort((a, b) => a.rank / a.of - b.rank / b.of);
  const tagOf = (key: StandoutKey) => say(code(key), 'watch_tag', {}, seed) ?? key;
  const standouts = all.slice(0, m.watch.standoutsMax)
    .map(({ key, own, rank, of }) => ({
      key, rank, of,
      tag: tagOf(key),
      text: say(code(key), 'watch_standout', { ...standoutSlots(key, row, own), rank: slot.count(rank), n: slot.count(of) }, seed) ?? '',
    }))
    .filter((entry) => entry.text);
  const n: Slot | null = slot.count(peers.length);
  // The meaning of the two strongest standouts, then how many measures stand out in all.
  const interest = standouts.length
    ? join([
      ...standouts.slice(0, 2).map((entry) => say(code(entry.key), 'watch_meaning', {}, seed)),
      say('STAND_LEAD', 'watch_interest', { ...constants, n, count: slot.count(all.length), measures: slot.count(measures.length) }, seed),
    ])
    : say('STAND_NONE', 'watch_interest', { ...constants, n }, seed);

  return { grade, reason: [lead, gap].filter(Boolean).join(' '), checks, interest: interest ?? '', standouts };
}

/**
 * The watch lens of any token against a snapshot's trending tokens (Token Screener and Token Autopsy).
 * A token outside the watchlist gets no grade and a reason that names the rule it misses; its Golden checks and ranks still show.
 */
export function tokenLens(row: TokenRow, trending: TokenRow[], asOf: Date): TokenLens {
  const peers = trending.some((peer) => peer.mint === row.mint) ? trending : [...trending, row];
  const lens = watchLens(row, peers, asOf);
  const seed = `${row.mint}|${asOf.toISOString()}`;
  const listed = watchable(row);
  const inTrending = row.trendingRank != null && trending.some((peer) => peer.mint === row.mint);
  const n = slot.count(peers.length);
  if (!listed) {
    const reason = row.state === 'Alive'
      ? say('WATCH_UNLISTED_ALIVE', 'watch_reason', { ...constants, score: slot.count(row.score) }, seed)
      : say('WATCH_UNLISTED_STATE', 'watch_reason', { ...constants, state: slot.text(row.state) }, seed);
    return {
      ...lens, grade: null, listed, trending: inTrending, reason: reason ?? '',
      interest: lens.standouts.length ? lens.interest : say('STAND_NONE_UNLISTED', 'watch_interest', { ...constants, n }, seed) ?? '',
    };
  }
  const off = inTrending ? null : say('WATCH_OFF_TRENDING', 'watch_reason', { n }, seed);
  return { ...lens, listed, trending: inTrending, reason: join([lens.reason, off]) };
}

/**
 * Token Autopsy grades on the snapshot row, which has no trade sample, so Top-5 concentration cannot fire there. When the
 * trade sample read now fires it, the grade keeps its rule and the reason says so with the share: a Clean or Golden grade
 * and a narrow circle of wallets are shown together, never one without the other.
 */
export function withSample(lens: TokenLens, sample: Signal[] | null, seed: string): TokenLens {
  const concentration = sample?.find((signal) => signal.key === 'concentration');
  if (!lens.grade || !sample || !concentration?.hit) return lens;
  const note = say('WATCH_SAMPLE_CONCENTRATED', 'watch_reason', {
    ...constants, grade: slot.text(lens.grade), top: slot.pct(concentration.value), cutoff: slot.pct(m.signals.concentration),
    score: slot.count(sample.filter((signal) => signal.hit).length),
  }, `${seed}|sample`);
  return { ...lens, reason: join([lens.reason, note]) };
}

/** A stored watch row with its lens. */
export function watchRow(row: TokenRow, peers: TokenRow[], asOf: Date, why: string): WatchRow {
  return {
    mint: row.mint, symbol: row.symbol, name: row.name, image: row.image, state: row.state,
    change: row.metrics.priceChange24h == null ? null : row.metrics.priceChange24h / 100,
    why, lens: watchLens(row, peers, asOf),
  };
}
