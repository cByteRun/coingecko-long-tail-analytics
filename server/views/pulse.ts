import { methodology as m, states as allStates } from '../../shared/methodology.ts';
import type { Narrative, Pulse, PulseScope, ResearchSummary, State, StateCount, SurvivalBucket, TokenRow } from '../../shared/types.ts';
import { constants } from '../copy/narratives.ts';
import { join, say, sentence, slot, type Slots } from '../copy/render.ts';
import { readReport } from '../media/daily.ts';
import { meta, recentTransitions, rowsOf, screenerTransitionCounts, snapshotHistory, snapshotNear } from '../store.ts';
import { isBondingCurve } from '../universe/pools.ts';
import { ageDays, compareLabel, day, isAlive, launchCohort, segmentRates, share } from './common.ts';

function counts(rows: TokenRow[]) {
  const total = rows.length;
  return Object.fromEntries(allStates.map((state) => {
    const count = rows.filter((row) => row.state === state).length;
    return [state, { count, share: share(count, total) ?? 0 }];
  })) as Record<State, { count: number; share: number }>;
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

/** Market Pulse text from the selected snapshot coverage. */
function narrative(rows: TokenRow[], scope: PulseScope, previousShare: number | null, moves: number, seed: string): Narrative {
  const zombies = rows.filter((row) => row.state === 'Zombie');
  const zShare = share(zombies.length, rows.length);
  const counts = new Map<string, number>();
  for (const row of zombies) for (const signal of row.signals) if (signal.hit) counts.set(signal.label, (counts.get(signal.label) ?? 0) + 1);
  const [topSignal] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [null];
  const healthy = rows.filter((row) => (row.state === 'Alive' || row.state === 'Reviving') && row.score <= m.watchScore).length;
  const leader = segmentRates(rows, (row) => row.sector)
    .filter((row) => row.name !== 'Unclassified' && row.classified >= m.sectorMin.study && row.aliveRate != null).sort((a, b) => b.aliveRate! - a.aliveRate!)[0];
  const frame = (zShare ?? 0) >= m.zombieShareHigh ? 'MKT_ZOMBIE_SHARE_HIGH' : 'MKT_ZOMBIE_SHARE_LOW';
  const slots: Slots = {
    ...constants,
    zombies: slot.count(zombies.length), total: slot.count(rows.length), share: slot.pct(zShare),
    previous_share: slot.pct(previousShare), top_signal: slot.text(topSignal?.toLowerCase()),
    unknown: slot.count(rows.filter((row) => row.state === 'Unknown').length), healthy: slot.count(healthy), moves: slot.count(moves),
    sector: slot.text(leader?.name), rate: slot.pct(leader?.aliveRate), n: slot.count(leader?.classified), sector_min: slot.count(m.sectorMin.study),
  };
  const highlight = say('MKT_HIGHLIGHT_COUNT', 'report_highlight', slots, seed) ?? '';
  return {
    headline: say(scope === 'trending' ? 'MKT_PULSE_TRENDING_HEADLINE' : 'MKT_PULSE_HEADLINE', 'pulse_headline',
      { ...slots, highlight: slot.text(highlight) }, seed) ?? '',
    highlight,
    body: join([
      sentence([say('MKT_ZOMBIE_SHARE', 'pulse_body', slots, seed), say('MKT_TOP_SIGNAL', 'pulse_body', slots, seed), say('MKT_PREVIOUS', 'pulse_body', slots, seed)]),
      say('MKT_PULSE_COVERAGE', 'pulse_body', slots, seed),
    ]),
    points: ['PT_ZOMBIES', 'PT_HEALTHY', 'PT_MOVES'].map((code) => say(code, 'pulse_point', slots, seed)).filter((text): text is string => !!text),
    notes: [
      { label: 'Market quality:', text: say(frame, 'pulse_matters', slots, seed) ?? '' },
      { label: 'Token hunting:', text: say('MKT_HEALTHY', 'pulse_matters', slots, seed) ?? '' },
      { label: 'Segments:', text: (leader ? say('COH_SECTOR_LEADS', 'pulse_matters', slots, seed) : say('COV_FEW_SECTORS', 'pulse_matters', slots, seed)) ?? '' },
    ].filter((note) => note.text),
  };
}

export async function latestResearch(until?: Date): Promise<ResearchSummary | null> {
  const report = await readReport(undefined, until);
  if (!report) return null;
  const { id, asOf, title, highlight, dek, tags } = report;
  return { id, asOf, title, highlight, dek, tags };
}

export async function pulse(compareDays = 7, scope: PulseScope = 'trending', snapshotId?: number): Promise<Pulse> {
  const history = await snapshotHistory();
  const snapshot = snapshotId === undefined ? history[0] : history.find((item) => item.id === snapshotId) ?? (await snapshotHistory(snapshotId))[0];
  const snapshots = ([...history, ...(snapshot && !history.includes(snapshot) ? [snapshot] : [])])
    .map((item) => ({ id: item.id, asOf: item.asOf.toISOString() }));
  const info = await meta(snapshot ?? null);
  if (!snapshot) {
    return {
      scope, snapshots, meta: info, narrative: { headline: '', highlight: '', body: '', points: [], notes: [] },
      insight: { zombies: 0, total: 0, share: null, previousShare: null }, compareLabel: null,
      states: allStates.map((state) => ({ state, count: 0, share: 0, deltaPp: null })),
      flow: { launched: 0, dexPools: 0, windowDays: 7, states: [] }, survival: [], sectors: [], launchpads: [], transitions: [], research: null,
    };
  }
  const now = snapshot.asOf.getTime();
  const rows = await rowsOf(snapshot.id, snapshot.asOf);
  const selectScope = (tokens: TokenRow[]) => scope === 'all' ? tokens : tokens.filter((row) => row.trendingRank != null);
  const selected = selectScope(rows);
  const current = counts(selected);

  const weekAgo = await snapshotNear(new Date(now - compareDays * day), snapshot.asOf, compareDays * day);
  const dayAgo = await snapshotNear(new Date(now - day), snapshot.asOf, m.compareDayHours * 3600000);
  const earlier = weekAgo ? selectScope(await rowsOf(weekAgo.id)) : [];
  const priorDay = dayAgo ? selectScope(weekAgo?.id === dayAgo.id ? earlier : await rowsOf(dayAgo.id)) : [];
  const before = earlier.length ? counts(earlier) : null;
  const yesterday = priorDay.length ? counts(priorDay) : null;

  const states: StateCount[] = allStates.map((state) => ({
    state, count: current[state].count, share: current[state].share,
    deltaPp: before ? (current[state].share - before[state].share) * 100 : null,
  }));

  const cohort = launchCohort(rows);
  const recent = cohort.filter((row) => row.launchpad !== 'Direct DEX' && (ageDays(row, now) ?? Infinity) <= 7);
  const migrated = recent.filter((row) => !isBondingCurve(row.dex));
  const flowCounts = counts(migrated);

  const moves = await screenerTransitionCounts(new Date(now - day), snapshot.asOf);
  return {
    scope, snapshots, meta: info,
    narrative: selected.length ? narrative(selected, scope, yesterday ? yesterday.Zombie.share : null, moves.total, snapshot.asOf.toISOString())
      : { headline: '', highlight: '', body: '', points: [], notes: [] },
    insight: {
      zombies: current.Zombie.count, total: selected.length, share: share(current.Zombie.count, selected.length),
      previousShare: yesterday ? yesterday.Zombie.share : null,
    },
    compareLabel: before && weekAgo ? compareLabel(weekAgo.asOf, snapshot.asOf) : null,
    states,
    flow: {
      launched: recent.length, dexPools: migrated.length, windowDays: 7,
      states: allStates.map((state) => ({ state, count: flowCounts[state].count, share: flowCounts[state].share })),
    },
    survival: survivalBuckets(cohort.length >= 20 ? cohort : rows, now),
    sectors: segmentRates(selected, (row) => row.sector).filter((row) => row.name !== 'Unclassified'),
    launchpads: segmentRates(selected, (row) => row.launchpad),
    transitions: await recentTransitions(5, new Date(now - day), undefined, snapshot.asOf),
    research: await latestResearch(snapshot.asOf),
  };
}

export const aliveShareOf = (rows: TokenRow[]) => share(rows.filter((row) => isAlive(row.state)).length, rows.length);
