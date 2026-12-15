import { marketRead, stateGlossary } from '../copy/read.ts';
import { methodology as m, states as allStates } from '../../shared/methodology.ts';
import type { ForwardSummary, GoldenHold, Narrative, Pulse, TransitionMatrixRow, PulseScope, PulseWatch, ResearchSummary, State, StateCount, SurvivalBucket, TokenRow, WatchGrade } from '../../shared/types.ts';
import { watchable, watchCoverage, watchGrade, watchRow } from '../copy/watch.ts';
import { constants } from '../copy/narratives.ts';
import { join, say, sentence, slot, type Slots } from '../copy/render.ts';
import { readReport, reportUpdate } from '../media/daily.ts';
import { forwardResults } from '../forward.ts';
import { confirmation } from './confirm.ts';
import { latestControls } from '../controls.ts';
import { fourReads } from '../../shared/regime.ts';
import { regimeSummary } from '../lifecycle/regime.ts';
import { outcomeTable, lifecycleMoves, meta, moveChecks, recentTransitions, rowsOf, screenerTransitionCounts, snapshotHistory, snapshotNear, tokenHistory, goldenPicks } from '../store.ts';
import { stateDurability } from '../lifecycle/durability.ts';
import { holdSummary } from '../lifecycle/retention.ts';
import { tally } from '../lifecycle/confirm.ts';
import { probeExit } from '../exit.ts';
import { isBondingCurve } from '../universe/pools.ts';
import { segmentFindings, segmentMoves, viewTotals } from './segments.ts';
import { ageDays, compareLabel, day, isAlive, launchCohort, segmentRates, share } from './common.ts';

function counts(rows: TokenRow[]) {
  const total = rows.length;
  return Object.fromEntries(allStates.map((state) => {
    const count = rows.filter((row) => row.state === state).length;
    return [state, { count, share: share(count, total) ?? 0 }];
  })) as Record<State, { count: number; share: number }>;
}

const featuredInto: State[] = ['Zombie', 'Golden', 'Dormant', 'Reviving', 'Declining', 'Alive'];

/**
 * The move Market Pulse and the Key insights rail lead with: a move a later snapshot has read again and that held,
 * of a token that moved the fewest times in the window (a settled move, not a token flipping at a cutoff),
 * into the state that says the most (Zombie first), then the deepest main pool. Without a held move, the first read
 * again, else the newest. Ordering only: no cutoff decides which moves qualify.
 */
export function featuredMove<T extends { mint: string; to: State; at: string | Date }>(
  moves: T[], outcomeOf: (move: T) => string, reserveOf: Map<string, number>,
): T | undefined {
  const perToken = new Map<string, number>();
  for (const move of moves) perToken.set(move.mint, (perToken.get(move.mint) ?? 0) + 1);
  const rank = (state: State) => { const index = featuredInto.indexOf(state); return index < 0 ? featuredInto.length : index; };
  const held = moves.filter((move) => outcomeOf(move) === 'held').sort((a, b) =>
    perToken.get(a.mint)! - perToken.get(b.mint)! || rank(a.to) - rank(b.to) || (reserveOf.get(b.mint) ?? 0) - (reserveOf.get(a.mint) ?? 0));
  return held[0] ?? moves.find((move) => outcomeOf(move) !== 'pending') ?? moves[0];
}

export function survivalBuckets(rows: TokenRow[], now: number): SurvivalBucket[] {
  const buckets = [
    { key: 'd0', label: 'D0', hint: '(Launch)', min: 0, max: 1 },
    { key: 'd1', label: 'D1', hint: '(+1 day)', min: 1, max: 2 },
    { key: 'd2', label: 'D2–89', hint: '(+2 to +89 days)', min: 2, max: 90 },
    { key: 'd90', label: 'D90+', hint: '(+90 days)', min: 90, max: Infinity },
  ];
  return buckets.map(({ key, label, hint, min, max }) => {
    const list = rows.filter((row) => {
      const age = ageDays(row, now);
      return age != null && age >= min && age < max && row.state !== 'Unknown';
    });
    const trading = list.filter((row) => row.state !== 'Dormant').length;
    return { key, label, hint, tokens: list.length, trading, share: share(trading, list.length) };
  });
}

/** Reading of the survival buckets. A bucket below the survival-point minimum adds no clause. */
function survivalNote(buckets: SurvivalBucket[], seed: string): string[] {
  const at = (key: string) => {
    const bucket = buckets.find((item) => item.key === key);
    return bucket && bucket.tokens >= m.curveMin ? bucket : null;
  };
  const [d1, mid, old] = [at('d1'), at('d2'), at('d90')];
  const slots: Slots = {
    d1: slot.count(d1?.trading), d1_n: slot.count(d1?.tokens), mid: slot.count(mid?.trading), mid_n: slot.count(mid?.tokens),
    old: slot.pct(old?.share), old_n: slot.count(old?.tokens),
  };
  return [say(mid ? 'SURV_PULSE_DROP' : 'SURV_PULSE_D1', 'pulse_survival', slots, seed), say('SURV_PULSE_OLD', 'pulse_survival', slots, seed)]
    .filter((text): text is string => !!text);
}

/** Market Pulse text from the selected snapshot coverage. */
function narrative(rows: TokenRow[], scope: PulseScope, previousShare: number | null, moves: number, seed: string,
  change?: { moved: number; hours: number; held: number; classified: number; hoursBack: number | null }): Narrative {
  const zombies = rows.filter((row) => row.state === 'Zombie');
  const zShare = share(zombies.length, rows.length);
  const counts = new Map<string, number>();
  for (const row of zombies) for (const signal of row.signals) if (signal.hit) counts.set(signal.label, (counts.get(signal.label) ?? 0) + 1);
  const [topSignal] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [null];
  const healthy = rows.filter((row) => (row.state === 'Golden' || row.state === 'Alive' || row.state === 'Reviving') && row.score <= m.watchScore).length;
  const leader = segmentRates(rows, (row) => row.sector)
    .filter((row) => row.name !== 'Unclassified' && row.classified >= m.sectorMin.study && row.aliveRate != null).sort((a, b) => b.aliveRate! - a.aliveRate!)[0];
  const frame = (zShare ?? 0) >= m.zombieShareHigh ? 'MKT_ZOMBIE_SHARE_HIGH' : 'MKT_ZOMBIE_SHARE_LOW';
  const slots: Slots = {
    ...constants,
    zombies: slot.count(zombies.length), total: slot.count(rows.length), share: slot.pct(zShare),
    previous_share: slot.pct(previousShare), top_signal: slot.text(topSignal?.toLowerCase()),
    // An empty Unknown group is not a finding: the coverage clause is skipped.
    unknown: slot.count(rows.filter((row) => row.state === 'Unknown').length || null), healthy: slot.count(healthy), moves: slot.count(moves),
    sector: slot.text(leader?.name), rate: slot.pct(leader?.aliveRate), n: slot.count(leader?.classified), sector_min: slot.count(m.sectorMin.study),
  };
  // The headline answers the main question first: how many tokens changed state in the window. Without a move it counts Zombie.
  const moveSlots: Slots = { moved: slot.count(change?.moved || null), total: slot.count(rows.length), hours: slot.count(change?.hours) };
  const movesHighlight = change?.moved ? say('MKT_HIGHLIGHT_MOVES', 'report_highlight', moveSlots, seed) : null;
  const highlight = movesHighlight ?? say('MKT_HIGHLIGHT_COUNT', 'report_highlight', slots, seed) ?? '';
  const headline = movesHighlight
    ? say(scope === 'trending' ? 'MKT_MOVES_TRENDING_HEADLINE' : 'MKT_MOVES_HEADLINE', 'pulse_headline', { ...moveSlots, highlight: slot.text(highlight) }, seed)
    : say(scope === 'trending' ? 'MKT_PULSE_TRENDING_HEADLINE' : 'MKT_PULSE_HEADLINE', 'pulse_headline', { ...slots, highlight: slot.text(highlight) }, seed);
  const held = change?.classified ? say('MKT_PULSE_HELD', 'pulse_body', {
    held: slot.count(change.held), classified: slot.count(change.classified), hours_back: slot.count(change.hoursBack),
  }, seed) : null;
  return {
    headline: headline ?? '',
    highlight,
    body: join([
      held,
      sentence([say('MKT_ZOMBIE_SHARE', 'pulse_body', slots, seed), say('MKT_TOP_SIGNAL', 'pulse_body', slots, seed), say('MKT_PREVIOUS', 'pulse_body', slots, seed)]),
      say('MKT_PULSE_COVERAGE', 'pulse_body', slots, seed),
      say('MKT_PULSE_NOTICE', 'pulse_body', slots, seed),
    ]),
    points: ['PT_ZOMBIES', 'PT_HEALTHY', 'PT_MOVES'].map((code) => say(code, 'pulse_point', slots, seed)).filter((text): text is string => !!text),
    notes: [
      { label: 'Market quality:', text: say(frame, 'pulse_matters', slots, seed) ?? '' },
      { label: 'Token hunting:', text: say('MKT_HEALTHY', 'pulse_matters', slots, seed) ?? '' },
      { label: 'Segments:', text: (leader ? say('COH_SECTOR_LEADS', 'pulse_matters', slots, seed) : say('COV_FEW_SECTORS', 'pulse_matters', slots, seed)) ?? '' },
    ].filter((note) => note.text),
  };
}

/** `live` adds the first line of what changed since publication, for the newest snapshot only. */
export async function latestResearch(until?: Date, live = false): Promise<ResearchSummary | null> {
  const report = await readReport(undefined, until);
  if (!report) return null;
  const { id, asOf, title, highlight, dek, tags } = report;
  const updateLine = live ? (await reportUpdate(report))?.text[0] : undefined;
  return { id, asOf, title, highlight, dek, tags, ...(updateLine ? { updateLine } : {}) };
}

/** What became of the states recorded about a day earlier: Zombie outcomes and the share of states that held. */
function trackRecord(earlier: TokenRow[], now: TokenRow[], then: Date | null, at: Date, seed: string): Pulse['track'] {
  if (!then || !earlier.length) {
    const text = say('COV_TRACK_PENDING', 'pulse_track', { track_hours: slot.count(m.trackMinHours) }, seed);
    return text ? { then: '', zombie: { n: 0, kept: 0, dormant: 0, active: 0, unread: 0 }, held: 0, classified: 0, text: [text], matrix: [] } : null;
  }
  const current = new Map(now.map((row) => [row.mint, row.state]));
  const flagged = earlier.filter((row) => row.state === 'Zombie');
  const reread = flagged.filter((row) => current.has(row.mint)).map((row) => current.get(row.mint)!);
  const zombie = {
    n: reread.length, kept: reread.filter((state) => state === 'Zombie').length,
    dormant: reread.filter((state) => state === 'Dormant').length,
    active: reread.filter((state) => isAlive(state)).length,
    unread: flagged.length - reread.length,
  };
  const classified = earlier.filter((row) => row.state !== 'Unknown' && current.has(row.mint) && current.get(row.mint) !== 'Unknown');
  const held = classified.filter((row) => current.get(row.mint) === row.state).length;
  const slots: Slots = {
    then: slot.time(then), hours: slot.count(Math.round((at.getTime() - then.getTime()) / 3600000)), n: slot.count(zombie.n || null), kept: slot.count(zombie.kept), dormant: slot.count(zombie.dormant),
    active: slot.count(zombie.active), unread: slot.count(zombie.unread || null),
    held: slot.count(held), classified: slot.count(classified.length || null),
  };
  const text = ['TRACK_ZOMBIE', 'TRACK_HELD', 'TRACK_UNREAD'].map((code) => say(code, 'pulse_track', slots, seed)).filter((line): line is string => !!line);
  return { then: then.toISOString(), zombie, held, classified: classified.length, text, matrix: transitionMatrix(earlier, current) };
}

/** Earlier state (rows, classified states only) against the state now, as recorded. A token missing now counts as not re-read. */
export function transitionMatrix(earlier: TokenRow[], current: Map<string, State>): TransitionMatrixRow[] {
  return allStates.filter((state) => state !== 'Unknown').map((state) => {
    const group = earlier.filter((row) => row.state === state);
    const to = Object.fromEntries(allStates.map((item) => [item, 0])) as Record<State, number>;
    let unread = 0;
    for (const row of group) {
      const now = current.get(row.mint);
      if (now) to[now]++;
      else unread++;
    }
    return { state, n: group.length, to, unread };
  }).filter((row) => row.n > 0);
}

/** The newest stored control result with its reading. */
function controlsRead(seed: string): Pulse['controls'] {
  const stored = latestControls();
  if (!stored) return null;
  const misses = stored.results.filter((result) => !result.pass);
  const text = [
    say('CTRL_SUMMARY', 'pulse_controls', { ...constants, passed: slot.count(stored.passed), total: slot.count(stored.total), at: slot.time(stored.recordedAt) }, seed),
    stored.results.some((result) => result.state === 'Zombie' || result.state === 'Dormant') ? null : say('CTRL_NO_ALARM', 'pulse_controls', {}, seed),
    ...misses.map((miss) => say('CTRL_MISS', 'pulse_controls', { symbol: slot.ticker(miss.symbol), state: slot.text(miss.state) }, seed)),
  ].filter((line): line is string => !!line);
  return {
    recordedAt: stored.recordedAt, methodology: stored.methodology, passed: stored.passed, total: stored.total,
    results: stored.results.map(({ symbol, mint, state, probeExit, pass }) => ({ symbol, mint, state, probeExit, pass })), text,
  };
}

function gradeText(grade: ForwardSummary, seed: string): string[] {
  const text: string[] = [];
  const alive = grade.rows.find((row) => row.state === 'Alive')!;
  const zombie = grade.rows.find((row) => row.state === 'Zombie')!;
  for (const test of grade.tests) {
    const line = say('FWD_RESULT', 'pulse_forward', {
      id: slot.text(test.id), state: slot.text(test.state), k: slot.count(test.k), n: slot.count(test.n || null),
      base_k: slot.count(test.baseK), base_n: slot.count(test.baseN || null), then: slot.time(grade.snapshotAsOf), hours: slot.num(grade.hours),
    }, seed);
    if (line) text.push(`${line} ${say(test.supported ? 'FWD_SUPPORTED' : 'FWD_NOT_SUPPORTED', 'pulse_forward', {}, seed) ?? ''}`.trim());
  }
  for (const test of grade.markerTests ?? []) {
    const line = say('FWD_MARKER_RESULT', 'pulse_forward', {
      id: slot.text(test.id), label: slot.text(test.label), against: slot.text(test.against), k: slot.count(test.k), n: slot.count(test.n || null),
      base_k: slot.count(test.baseK), base_n: slot.count(test.baseN || null), then: slot.time(grade.snapshotAsOf), hours: slot.num(grade.hours),
    }, seed);
    if (line) text.push(`${line} ${say(test.supported ? 'FWD_SUPPORTED' : 'FWD_NOT_SUPPORTED', 'pulse_forward', {}, seed) ?? ''}`.trim());
  }
  for (const test of grade.flowTests ?? []) {
    const line = say('FWD_FLOW_RESULT', 'pulse_forward', {
      id: slot.text(test.id), level: slot.text(test.level), k: slot.count(test.k), n: slot.count(test.n || null),
      base_k: slot.count(test.baseK), base_n: slot.count(test.baseN || null), then: slot.time(grade.snapshotAsOf), hours: slot.num(grade.hours),
    }, seed);
    if (line) text.push(`${line} ${say(test.supported ? 'FWD_SUPPORTED' : 'FWD_NOT_SUPPORTED', 'pulse_forward', {}, seed) ?? ''}`.trim());
  }
  const extra = [
    say('FWD_EXIT', 'pulse_forward', {
      ...constants, narrowed: slot.count(zombie.exitNarrowed), exit_n: slot.count(zombie.exitRead || null),
      base_narrowed: slot.count(alive.exitNarrowed), base_exit_n: slot.count(alive.exitRead || null),
    }, seed),
    say('FWD_UNREAD', 'pulse_forward', { unread: slot.count(grade.rows.reduce((sum, row) => sum + row.unread, 0) || null) }, seed),
    say('FWD_DEFINITION', 'pulse_forward', { ...constants }, seed),
    say('FWD_AGE_CONTEXT', 'pulse_forward', {}, seed),
  ];
  text.push(...extra.filter((line): line is string => !!line));
  return text;
}

/** The newest graded forward-test lock and its reading, or the lock waiting for its grade. Only on the newest snapshot. */
export function forwardRead(seed = 'forward-proof'): Pulse['forward'] {
  const { locks, graded } = forwardResults();
  const pendingLock = locks.find((lock) => lock.due.length);
  const pending = pendingLock ? {
    lock: pendingLock.id, snapshotAsOf: pendingLock.snapshotAsOf, due: pendingLock.due, tokens: pendingLock.tokens, states: pendingLock.states, flows: pendingLock.flows,
    dueAt: pendingLock.due.map((h) => new Date(Date.parse(pendingLock.snapshotAsOf) + h * 3600000).toISOString()),
  } : null;
  const newest = graded.filter((item) => item.lock === graded[0]?.lock).at(-1);
  const pendingText: string[] = [];
  if (pending) {
    const lock = locks.find((item) => item.id === pending.lock)!;
    const due = new Date(Date.parse(pending.snapshotAsOf) + pending.due[0] * 3600000);
    const line = say('COV_FORWARD_PENDING', 'pulse_forward', { tokens: slot.count(lock.tokens), then: slot.time(pending.snapshotAsOf), due: slot.time(due) }, seed);
    if (line) pendingText.push(line);
    if (pending.flows) {
      const flowLine = say('COV_FORWARD_FLOW_PENDING', 'pulse_forward', {
        inflow: slot.count(pending.flows.Inflow ?? 0), outflow: slot.count(pending.flows.Outflow ?? 0), steady: slot.count(pending.flows.Steady ?? 0),
      }, seed);
      if (flowLine) pendingText.push(flowLine);
    }
  }
  if (!newest && !pending) return null;
  const empty = { lock: '', snapshotAsOf: '', horizon: 0, hours: 0, gradedAt: '', methodology: '', rules: '', rows: [], tests: [], ageBreakdown: [] };
  const results = graded.map((grade) => ({ ...grade, text: gradeText(grade, seed) }));
  const text = [...(results.find((grade) => grade.lock === newest?.lock && grade.horizon === newest?.horizon)?.text ?? []), ...pendingText];
  return { ...(newest ?? empty), text, pending, results, pendingText };
}

/** Migration rate of the 7-day launchpad cohort and the reasons its migrated pools are Unknown. */
function flowNote(launched: number, migrated: TokenRow[], days: number, seed: string): string[] {
  const unknown = migrated.filter((row) => row.state === 'Unknown');
  const by = (code: string) => unknown.filter((row) => row.code === code).length;
  const slots: Slots = {
    ...constants,
    launched: slot.count(launched), pools: slot.count(migrated.length || null), days: slot.count(days),
    rate: slot.pct(launched ? migrated.length / launched : null),
    unknown: slot.count(unknown.length || null), thin: slot.count(by('STATE_UNKNOWN_THIN_RESERVE')),
    few: slot.count(by('STATE_UNKNOWN_FEW_TRADES')), none: slot.count(by('STATE_UNKNOWN_NO_DATA')),
  };
  return ['FLOW_MIGRATED', 'FLOW_UNKNOWN'].map((code) => say(code, 'pulse_flow', slots, seed)).filter((text): text is string => !!text);
}

/** `visit` is the reader's previous visit; within `briefVisit` it opens the Daily Brief window instead of the last 24h. */
const watchGrades: WatchGrade[] = ['Golden', 'Revival', 'Clean'];
const isSnapshotWatch = (row: TokenRow) => row.trendingRank != null && watchable(row);

function snapshotWatch(rows: TokenRow[], asOf: Date, baseline: { rows: TokenRow[]; asOf: Date } | null): PulseWatch {
  const trending = rows.filter((row) => row.trendingRank != null);
  const ranked = trending.filter(watchable).sort((a, b) => a.trendingRank! - b.trendingRank!);
  const currentGrades = ranked.map((row) => ({ row, grade: watchGrade(row) }));
  const earlier = baseline?.rows.filter(isSnapshotWatch).map((row) => ({ row, grade: watchGrade(row) }));
  const currentByMint = new Map(rows.map((row) => [row.mint, row]));
  const exitCounts: NonNullable<PulseWatch['exitCounts']> = {};
  for (const row of trending) {
    const { level } = probeExit(row.metrics.reserveUsd);
    exitCounts[level] = (exitCounts[level] ?? 0) + 1;
  }
  return {
    trending: trending.length,
    exitCounts,
    ticker: watchGrades.flatMap((grade) => currentGrades.filter((entry) => entry.grade === grade)
      .map(({ row: { mint, symbol, image, state } }) => ({ mint, symbol, image, state, grade }))).slice(0, 10),
    coverage: watchCoverage(trending, asOf),
    grades: watchGrades.map((grade) => {
      const group = currentGrades.filter((entry) => entry.grade === grade);
      const example = group[0]?.row;
      return { grade, count: group.length, example: example ? watchRow(example, trending, asOf, example.why) : null };
    }),
    track: baseline && earlier ? {
      asOf: baseline.asOf.toISOString(),
      grades: watchGrades.map((grade) => {
        const group = earlier.filter((entry) => entry.grade === grade);
        const result = { grade, total: group.length, kept: 0, changed: 0, left: 0, unread: 0 };
        for (const { row } of group) {
          const current = currentByMint.get(row.mint);
          if (!current || current.state === 'Unknown') result.unread++;
          else if (!isSnapshotWatch(current)) result.left++;
          else if (watchGrade(current) === grade) result.kept++;
          else result.changed++;
        }
        return result;
      }),
    } : null,
  };
}

export async function pulse(compareDays = 7, scope: PulseScope = 'trending', snapshotId?: number, visit?: Date): Promise<Pulse> {
  const history = await snapshotHistory();
  const snapshot = snapshotId === undefined ? history[0] : history.find((item) => item.id === snapshotId) ?? (await snapshotHistory(snapshotId))[0];
  const snapshots = ([...history, ...(snapshot && !history.includes(snapshot) ? [snapshot] : [])])
    .map((item) => ({ id: item.id, asOf: item.asOf.toISOString() }));
  const info = await meta(snapshot ?? null);
  if (!snapshot) {
    return {
      scope, snapshots, meta: info, featuredTransition: null, watch: null, forward: null, confirm: null, controls: null, narrative: { headline: '', highlight: '', body: '', points: [], notes: [] },
      insight: { zombies: 0, total: 0, share: null, previousShare: null }, compareLabel: null, comparison: null, brief: null, track: null, flowNote: [],
      states: allStates.map((state) => ({ state, count: 0, share: 0, deltaPp: null })),
      flow: { launched: 0, dexPools: 0, windowDays: 7, states: [] }, survival: [], survivalNote: [], segments: { since: null, sector: [], launchpad: [], text: { sector: { moved: '', held: '', zombie: '' }, launchpad: { moved: '', held: '', zombie: '' } } }, sectors: [], launchpads: [], transitions: [], research: null, read: null, glossary: stateGlossary(''),
    };
  }
  const now = snapshot.asOf.getTime();
  const rows = await rowsOf(snapshot.id, snapshot.asOf);
  const selectScope = (tokens: TokenRow[]) => scope === 'all' ? tokens : tokens.filter(scope === 'watch' ? isSnapshotWatch : (row) => row.trendingRank != null);
  const selected = selectScope(rows);
  const current = counts(selected);

  const target = new Date(now - compareDays * day);
  const fullComparison = await snapshotNear(target, snapshot.asOf, compareDays * day);
  const baseline = fullComparison ?? await snapshotNear(target, snapshot.asOf, 1);
  const dayAgo = await snapshotNear(new Date(now - day), snapshot.asOf, m.compareDayHours * 3600000);
  const earlierRows = baseline ? await rowsOf(baseline.id) : [];
  const dayRows = dayAgo ? (baseline?.id === dayAgo.id ? earlierRows : await rowsOf(dayAgo.id)) : [];
  const earlier = selectScope(earlierRows);
  const priorDay = selectScope(dayRows);
  const before = earlier.length && selected.length ? counts(earlier) : null;
  const yesterday = priorDay.length ? counts(priorDay) : null;

  const states: StateCount[] = allStates.map((state) => ({
    state, count: current[state].count, share: current[state].share,
    deltaPp: before ? (current[state].share - before[state].share) * 100 : null,
  }));
  const largest = states.reduce((a, b) => Math.abs(b.deltaPp ?? 0) > Math.abs(a.deltaPp ?? 0) ? b : a);
  const comparison = before && baseline ? {
    asOf: baseline.asOf.toISOString(), tokens: earlier.length, shorter: !fullComparison,
    summary: largest.deltaPp ? say('MKT_PULSE_SHIFT', 'pulse_body', {
      state: slot.text(largest.state), before: slot.num(before[largest.state].share * 100),
      after: slot.num(largest.share * 100), delta: slot.pp(largest.deltaPp),
    }, snapshot.asOf.toISOString()) ?? '' : '',
  } : null;

  const cohort = launchCohort(rows);
  const recent = cohort.filter((row) => row.launchpad !== 'Direct DEX' && (ageDays(row, now) ?? Infinity) <= 7);
  const migrated = recent.filter((row) => !isBondingCurve(row.dex));
  const flowCounts = counts(migrated);

  const seed = snapshot.asOf.toISOString();
  const survival = survivalBuckets(cohort.length >= 20 ? cohort : rows, now);
  const sectors = segmentRates(selected, (row) => row.sector).filter((row) => row.name !== 'Unclassified');
  const launchpads = segmentRates(selected, (row) => row.launchpad);
  const moves = await screenerTransitionCounts(new Date(now - day), snapshot.asOf);
  // A day-old snapshot when there is one; otherwise the closest one that is old enough, with its real age in the text.
  const trackFrom = dayAgo ?? await snapshotNear(new Date(now - day), snapshot.asOf, m.trackMinHours * 3600000);
  const trackRows = !trackFrom ? [] : trackFrom.id === dayAgo?.id ? dayRows : await rowsOf(trackFrom.id);
  const watch = snapshotWatch(rows, snapshot.asOf, trackFrom ? { rows: trackRows, asOf: trackFrom.asOf } : null);
  const gap = visit ? now - visit.getTime() : NaN;
  const sinceVisit = gap >= m.briefVisit.minHours * 3600000 && gap <= m.briefVisit.maxDays * day;
  const since = sinceVisit ? visit! : new Date(now - day);
  const inView = new Set(selected.map((row) => row.mint));
  const scoped = (await lifecycleMoves(since, snapshot.asOf)).filter((move) => inView.has(move.mint));
  const into = (state: State) => scoped.filter((move) => move.to === state).length;
  const briefSlots: Slots = {
    since: slot.time(since), moved: slot.count(scoped.length),
    zombie_in: slot.count(into('Zombie')), reviving_in: slot.count(into('Reviving')), dormant_in: slot.count(into('Dormant')),
  };
  const brief = selected.length ? {
    since: since.toISOString(), sinceVisit, moved: scoped.length,
    into: allStates.filter((state) => state !== 'Unknown').map((state) => ({ state, count: into(state) })),
    text: say(scoped.length ? 'BRIEF_MOVES' : 'BRIEF_QUIET', 'pulse_brief', briefSlots, snapshot.asOf.toISOString()) ?? '',
  } : null;
  // The 24h moves feed the card below; without a visit window they are also the brief's window, so they are read once.
  let dayRead: ReturnType<typeof recentTransitions> | undefined;
  const dayMoves = () => (dayRead ??= recentTransitions(400, new Date(now - day), undefined, snapshot.asOf, true));
  const windowMoves = (await (sinceVisit ? recentTransitions(400, since, undefined, snapshot.asOf, true) : dayMoves())).filter((move) => inView.has(move.mint));
  // Latest move insight: the newest move a later snapshot has read again, so its outcome is known; else the newest.
  let latestMove: Pulse['latestMove'] = null;
  const readAgain = await moveChecks(since, snapshot.asOf);
  const viewChecks = readAgain.filter((check) => inView.has(check.mint));
  const bySector = segmentMoves(selected, scoped, viewChecks, (row) => row.sector);
  const byLaunchpad = segmentMoves(selected, scoped, viewChecks, (row) => row.launchpad);
  const segmentView = viewTotals(selected, scoped, viewChecks);
  const outcomeOf = new Map(readAgain.map((check) => [`${check.mint}|${check.at}`, check.check]));
  const pick = featuredMove(windowMoves, (move) => outcomeOf.get(`${move.mint}|${new Date(move.at).toISOString()}`) ?? 'pending',
    new Map(rows.map((row) => [row.mint, row.metrics.reserveUsd ?? 0])));
  if (pick) {
    const [history, tokenMoves, base] = await Promise.all([
      tokenHistory(pick.mint), recentTransitions(20, undefined, pick.mint, snapshot.asOf),
      moveChecks(new Date(0), snapshot.asOf, { from: pick.from, to: pick.to }),
    ]);
    const until = history.filter((row) => row.asOf <= snapshot.asOf);
    const current = until.at(-1);
    if (current) latestMove = {
      move: pick,
      durability: stateDurability({
        state: current.state as State, history: until.map((row) => ({ asOf: row.asOf, state: row.state as State })), moves: tokenMoves,
        base: { ...tally(base.map((row) => row.check)), since: base.map((row) => row.at).sort()[0] ?? null },
        asOf: snapshot.asOf.toISOString(), seed: `${pick.mint}|${snapshot.asOf.toISOString()}`,
        // The featured move is the one read, even when the token moved again after it.
        focus: { from: pick.from, to: pick.to, at: new Date(pick.at).toISOString() },
      }),
    };
  }
  const recorded = trackRecord(selectScope(trackRows), rows, trackFrom?.asOf ?? null, snapshot.asOf, seed);
  const track = recorded && trackFrom && recorded.then ? { ...recorded, thenSnapshot: trackFrom.id } : recorded;
  const change = {
    moved: scoped.length, hours: Math.round((now - since.getTime()) / 3600000),
    held: track?.held ?? 0, classified: track?.classified ?? 0,
    hoursBack: trackFrom ? Math.round((now - trackFrom.asOf.getTime()) / 3600000) : null,
  };
  const confirmed = confirmation(viewChecks, since, seed, scope);
  // Four reads of the tokens in view, docs/METHODOLOGY.md#four-reads: Liquidity Flow and durability come with the Screener rows.
  const outcomes = await outcomeTable(snapshot.asOf).catch(() => null);
  const screened = await (await import('./cached.ts')).cachedScreener(snapshot.id === history[0]?.id ? undefined : snapshot.id).catch(() => null);
  const readRows = screened ? selectScope(screened.tokens) : [];
  const regime = outcomes && readRows.length
    ? regimeSummary(readRows.map((row) => ({ mint: row.mint, weight: 1, reads: fourReads(row, outcomes) })), 'scope', seed) : undefined;
  return {
    scope, snapshots, meta: info,
    ...(outcomes ? { outcomes } : {}),
    ...(regime ? { regime } : {}),
    featuredTransition: windowMoves[0] ?? null,
    latestMove,
    goldenHold: await goldenHoldOf(snapshot.id, snapshot.asOf),
    watch,
    read: scope !== 'watch' && selected.length ? { ...marketRead(selected, windowMoves, scoped, brief?.text ?? '', seed), answers: railAnswers(confirmed, states, seed) } : null,
    glossary: stateGlossary(seed),
    narrative: scope !== 'watch' && selected.length ? narrative(selected, scope, yesterday ? yesterday.Zombie.share : null, moves.classified, snapshot.asOf.toISOString(), change)
      : { headline: '', highlight: '', body: '', points: [], notes: [] },
    insight: {
      zombies: current.Zombie.count, total: selected.length, share: share(current.Zombie.count, selected.length),
      previousShare: yesterday ? yesterday.Zombie.share : null,
    },
    compareLabel: comparison && baseline ? compareLabel(baseline.asOf, snapshot.asOf) : null,
    comparison,
    brief,
    states,
    track,
    controls: controlsRead(seed),
    confirm: confirmed,
    forward: snapshot.id === history[0]?.id ? forwardRead(seed) : null,
    flowNote: flowNote(recent.length, migrated, 7, seed),
    flow: {
      launched: recent.length, dexPools: migrated.length, windowDays: 7,
      states: allStates.map((state) => ({ state, count: flowCounts[state].count, share: flowCounts[state].share })),
    },
    survival,
    survivalNote: survivalNote(survival, seed),
    segments: { since: since.toISOString(), sector: bySector, launchpad: byLaunchpad, text: { sector: segmentFindings(bySector, 'sector', since.toISOString(), seed, segmentView), launchpad: segmentFindings(byLaunchpad, 'launchpad', since.toISOString(), seed, segmentView) } },
    sectors,
    launchpads,
    // The card names the 24h before the snapshot and sits beside the brief, so it lists the same view's tokens.
    transitions: (await dayMoves()).filter((move) => inView.has(move.mint)).slice(0, 5),
    research: await latestResearch(snapshot.asOf, snapshot.id === history[0]?.id),
  };
}

/**
 * Market Pulse rail: did the moves of the window hold at the next snapshot, and which state's share moved most against
 * the comparison snapshot. Generated here so the rail prints answers, not labels.
 */
function railAnswers(confirm: { held: number; reverted: number; onward: number } | null, states: { state: string; share: number | null; deltaPp: number | null }[], seed: string) {
  const read = confirm ? confirm.held + confirm.reverted + confirm.onward : 0;
  const top = [...states].filter((row) => row.share != null && row.deltaPp != null && row.deltaPp !== 0)
    .sort((a, b) => Math.abs(b.deltaPp!) - Math.abs(a.deltaPp!))[0];
  return {
    held: read ? say('READ_TAG_HELD', 'read_tag', { held: slot.count(confirm!.held), read: slot.count(read) }, `${seed}|rail`) : null,
    mix: top ? say('READ_TAG_MIX', 'read_tag', { state: slot.text(top.state), share_before: slot.pct(top.share! - top.deltaPp! / 100), share_now: slot.pct(top.share) }, `${seed}|rail`) : null,
  };
}

export const aliveShareOf = (rows: TokenRow[]) => share(rows.filter((row) => isAlive(row.state)).length, rows.length);

/** Golden retention reads every stored observation, so it is kept per snapshot. */
const holdCache = new Map<number, GoldenHold>();
async function goldenHoldOf(id: number, asOf: Date): Promise<GoldenHold> {
  const cached = holdCache.get(id);
  if (cached) return cached;
  const result = holdSummary(await goldenPicks(asOf), `golden-hold|${asOf.toISOString()}`);
  holdCache.clear();
  holdCache.set(id, result);
  return result;
}
