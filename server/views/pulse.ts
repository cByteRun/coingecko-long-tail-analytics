import { desc } from 'drizzle-orm';
import { methodology as m, states as allStates } from '../../shared/methodology.ts';
import type { Narrative, Pulse, ResearchSummary, State, StateCount, SurvivalBucket, TokenRow } from '../../shared/types.ts';
import { constants } from '../copy/narratives.ts';
import { join, say, sentence, slot, type Slots } from '../copy/render.ts';
import { db } from '../db/client.ts';
import { reports } from '../db/schema.ts';
import { latestSnapshot, meta, recentTransitions, rowsOf, screenerTransitionCounts, snapshotNear } from '../store.ts';
import { isBondingCurve } from '../universe/pools.ts';
import { ageDays, compareLabel, day, isAlive, launchCohort, segmentRates, share } from './common.ts';

const cardStates: State[] = ['Alive', 'Declining', 'Zombie', 'Dormant', 'Reviving'];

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

/** Market Pulse text from the trending snapshot, see docs/METHODOLOGY.md#where-each-text-appears. */
function narrative(trending: TokenRow[], rows: TokenRow[], previousShare: number | null, moves: number, seed: string): Narrative {
  const zombies = trending.filter((row) => row.state === 'Zombie');
  const zShare = share(zombies.length, trending.length);
  const counts = new Map<string, number>();
  for (const row of zombies) for (const signal of row.signals) if (signal.hit) counts.set(signal.label, (counts.get(signal.label) ?? 0) + 1);
  const [topSignal] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [null];
  const healthy = trending.filter((row) => (row.state === 'Alive' || row.state === 'Reviving') && row.score <= m.watchScore).length;
  const leader = segmentRates(rows, (row) => row.sector)
    .filter((row) => row.name !== 'Unclassified' && row.classified >= m.sectorMin.study && row.aliveRate != null).sort((a, b) => b.aliveRate! - a.aliveRate!)[0];
  const frame = (zShare ?? 0) >= m.zombieShareHigh ? 'MKT_ZOMBIE_SHARE_HIGH' : 'MKT_ZOMBIE_SHARE_LOW';
  const slots: Slots = {
    ...constants,
    zombies: slot.count(zombies.length), total: slot.count(trending.length), share: slot.pct(zShare),
    previous_share: slot.pct(previousShare), top_signal: slot.text(topSignal?.toLowerCase()),
    alive: slot.count(trending.filter((row) => row.state === 'Alive').length), healthy: slot.count(healthy), moves: slot.count(moves),
    sector: slot.text(leader?.name), rate: slot.pct(leader?.aliveRate), n: slot.count(leader?.classified), sector_min: slot.count(m.sectorMin.study),
  };
  const highlight = say('MKT_HIGHLIGHT_COUNT', 'report_highlight', slots, seed) ?? '';
  return {
    headline: say(frame, 'pulse_headline', { ...slots, highlight: slot.text(highlight) }, seed) ?? '',
    highlight,
    body: join([
      sentence([say('MKT_ZOMBIE_SHARE', 'pulse_body', slots, seed), say('MKT_TOP_SIGNAL', 'pulse_body', slots, seed), say('MKT_PREVIOUS', 'pulse_body', slots, seed)]),
      say('MKT_ALIVE_COUNT', 'pulse_body', slots, seed),
    ]),
    points: ['PT_ZOMBIES', 'PT_HEALTHY', 'PT_MOVES'].map((code) => say(code, 'pulse_point', slots, seed)).filter((text): text is string => !!text),
    notes: [
      { label: 'Market quality:', text: say(frame, 'pulse_matters', slots, seed) ?? '' },
      { label: 'Token hunting:', text: say('MKT_HEALTHY', 'pulse_matters', slots, seed) ?? '' },
      { label: 'Segments:', text: (leader ? say('COH_SECTOR_LEADS', 'pulse_matters', slots, seed) : say('COV_FEW_SECTORS', 'pulse_matters', slots, seed)) ?? '' },
    ].filter((note) => note.text),
  };
}

export async function latestResearch(): Promise<ResearchSummary | null> {
  const database = await db();
  const [row] = await database.select().from(reports).orderBy(desc(reports.asOf)).limit(1);
  if (!row) return null;
  const { id, asOf, title, highlight, dek, tags } = row.payload as ResearchSummary;
  return { id, asOf, title, highlight, dek, tags };
}

export async function pulse(compareDays = 7): Promise<Pulse> {
  const snapshot = await latestSnapshot();
  const info = await meta(snapshot);
  if (!snapshot) {
    return {
      meta: info, narrative: { headline: '', highlight: '', body: '', points: [], notes: [] },
      insight: { zombies: 0, total: 0, share: null, previousShare: null }, compareLabel: null,
      states: cardStates.map((state) => ({ state, count: 0, share: 0, deltaPp: null })),
      flow: { launched: 0, dexPools: 0, windowDays: 7, states: [] }, survival: [], sectors: [], launchpads: [], transitions: [], research: null,
    };
  }
  const now = snapshot.asOf.getTime();
  const rows = await rowsOf(snapshot.id);
  const trending = rows.filter((row) => row.trendingRank != null);
  const current = counts(trending);

  const weekAgo = await snapshotNear(new Date(now - compareDays * day), snapshot.asOf);
  const dayAgo = await snapshotNear(new Date(now - day), snapshot.asOf, m.compareDayHours * 3600000);
  const before = weekAgo ? counts((await rowsOf(weekAgo.id)).filter((row) => row.trendingRank != null)) : null;
  const yesterday = dayAgo ? counts((await rowsOf(dayAgo.id)).filter((row) => row.trendingRank != null)) : null;

  const states: StateCount[] = cardStates.map((state) => ({
    state, count: current[state].count, share: current[state].share,
    deltaPp: before ? (current[state].share - before[state].share) * 100 : null,
  }));

  const cohort = launchCohort(rows);
  const recent = cohort.filter((row) => row.launchpad !== 'Direct DEX' && (ageDays(row, now) ?? Infinity) <= 7);
  const migrated = recent.filter((row) => !isBondingCurve(row.dex));
  const flowCounts = counts(migrated);

  const moves = await screenerTransitionCounts(new Date(now - day));
  return {
    meta: info,
    narrative: narrative(trending, rows, yesterday ? yesterday.Zombie.share : null, moves.total, snapshot.asOf.toISOString()),
    insight: {
      zombies: current.Zombie.count, total: trending.length, share: share(current.Zombie.count, trending.length),
      previousShare: yesterday ? yesterday.Zombie.share : null,
    },
    compareLabel: weekAgo ? compareLabel(weekAgo.asOf, snapshot.asOf) : null,
    states,
    flow: {
      launched: recent.length, dexPools: migrated.length, windowDays: 7,
      states: cardStates.map((state) => ({ state, count: flowCounts[state].count, share: flowCounts[state].share })),
    },
    survival: survivalBuckets(cohort.length >= 20 ? cohort : rows, now),
    sectors: segmentRates(rows, (row) => row.sector).filter((row) => row.name !== 'Unclassified'),
    launchpads: segmentRates(rows, (row) => row.launchpad),
    transitions: await recentTransitions(5),
    research: await latestResearch(),
  };
}

export const aliveShareOf = (rows: TokenRow[]) => share(rows.filter((row) => isAlive(row.state)).length, rows.length);
