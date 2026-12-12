import type { State, SurvivalStudy, TokenRow } from '../../shared/types.ts';
import { latestSnapshot, meta, rowsOf, snapshotNear } from '../store.ts';
import { dexName } from '../universe/pools.ts';
import { ageDays, day, isAlive, launchCohort, segmentRates, share } from './common.ts';

export interface CohortFilter { launchpad?: string; dex?: string; sector?: string; days?: number; age?: string }

const ages: Record<string, [number, number]> = { d0: [0, 1], d1: [1, 7], d7: [7, 30], d30: [30, 90], d90: [90, Infinity] };
const pct = (value: number | null) => (value == null ? '—' : `${(value * 100).toFixed(1)}%`);

function apply(rows: TokenRow[], filter: CohortFilter, now: number) {
  return rows.filter((row) => {
    const age = ageDays(row, now);
    if (filter.launchpad && row.launchpad !== filter.launchpad) return false;
    if (filter.dex && dexName(row.dex) !== filter.dex) return false;
    if (filter.sector && row.sector !== filter.sector) return false;
    if (filter.days && (age == null || age > filter.days)) return false;
    if (filter.age && ages[filter.age]) {
      const [min, max] = ages[filter.age];
      if (age == null || age < min || age >= max) return false;
    }
    return row.state !== 'Unknown';
  });
}

function curve(rows: TokenRow[], now: number) {
  return [['D0', 0], ['D1', 1], ['D7', 7], ['D30', 30], ['D90+', 90]].map(([label, min]) => {
    const eligible = rows.filter((row) => (ageDays(row, now) ?? -1) >= (min as number));
    return { day: label as string, share: eligible.length >= 3 ? share(eligible.filter((row) => isAlive(row.state)).length, eligible.length) : null };
  });
}

export async function survival(filter: CohortFilter): Promise<SurvivalStudy> {
  const snapshot = await latestSnapshot();
  const info = await meta(snapshot);
  const now = snapshot?.asOf.getTime() ?? Date.now();
  const all = snapshot ? launchCohort(await rowsOf(snapshot.id)) : [];
  const rows = apply(all, filter, now);
  const rate = (list: TokenRow[], test: (state: State) => boolean) => share(list.filter((row) => test(row.state)).length, list.length);
  const aliveShare = rate(rows, isAlive);
  const sectors = segmentRates(rows, (row) => row.sector, 3).filter((row) => row.name !== 'Unclassified');
  const meme = sectors.find((row) => row.name === 'Meme');
  const best = sectors.filter((row) => row.name !== 'Meme').sort((a, b) => (b.aliveRate ?? 0) - (a.aliveRate ?? 0))[0];

  const segments = [{ key: 'all', label: 'All Tokens', list: rows }, ...['AI', 'Meme'].map((sector) => ({
    key: sector.toLowerCase(), label: sector, list: rows.filter((row) => row.sector === sector),
  }))];

  const launchpads = segmentRates(rows, (row) => row.launchpad);
  const combos = segmentRates(rows, (row) => `${row.launchpad}|${row.sector}`).slice(0, 6).map((row) => {
    const [launchpad, sector] = row.name.split('|');
    return { ...row, launchpad, sector };
  });

  const topLaunchpads = launchpads.slice(0, 4).map((row) => row.name);
  const dexCounts = new Map<string, number>();
  for (const row of rows) dexCounts.set(dexName(row.dex), (dexCounts.get(dexName(row.dex)) ?? 0) + 1);
  const topDexes = [...dexCounts].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name]) => name);
  const lp = (row: TokenRow) => (topLaunchpads.includes(row.launchpad) ? row.launchpad : 'Others');
  const dx = (row: TokenRow) => (topDexes.includes(dexName(row.dex)) ? dexName(row.dex) : 'Others');
  const flowState = (row: TokenRow): State => (isAlive(row.state) ? 'Alive' : row.state);
  const tally = <T extends string>(key: (row: TokenRow) => T) => {
    const map = new Map<T, number>();
    for (const row of rows) map.set(key(row), (map.get(key(row)) ?? 0) + 1);
    return map;
  };
  const links = new Map<string, { from: string; to: string; count: number; layer: 0 | 1 }>();
  for (const row of rows) {
    for (const [from, to, layer] of [[lp(row), dx(row), 0], [dx(row), flowState(row), 1]] as const) {
      const id = `${layer}:${from}:${to}`;
      const link = links.get(id) ?? { from, to, count: 0, layer };
      link.count += 1;
      links.set(id, link);
    }
  }

  const weekAgo = snapshot ? await snapshotNear(new Date(now - 7 * day), snapshot.asOf) : null;
  const previous = weekAgo ? apply(launchCohort(await rowsOf(weekAgo.id)), filter, weekAgo.asOf.getTime()) : null;
  const delta = (list: TokenRow[] | null, sector?: string) => {
    if (!list) return null;
    const before = rate(sector ? list.filter((row) => row.sector === sector) : list, isAlive);
    const after = rate(sector ? rows.filter((row) => row.sector === sector) : rows, isAlive);
    return before == null || after == null ? null : (after - before) * 100;
  };
  const allDelta = delta(previous);
  const weekRows = [
    { label: 'Alive-Rate (cohort)', value: aliveShare, deltaPp: allDelta },
    ...(best ? [{ label: `${best.name} Survival`, value: best.aliveRate, deltaPp: delta(previous, best.name) }] : []),
    ...(meme ? [{ label: 'Meme Survival', value: meme.aliveRate, deltaPp: delta(previous, 'Meme') }] : []),
  ];
  const direction = allDelta == null ? null : allDelta >= 0 ? 'improved' : 'weakened';

  return {
    meta: info,
    insight: {
      aliveShare, zombieShare: rate(rows, (state) => state === 'Zombie'), dormantShare: rate(rows, (state) => state === 'Dormant'),
      launches: rows.length, days: filter.days ?? 90,
      bestSector: best?.name ?? null,
      bestRatio: best?.aliveRate && meme?.aliveRate ? best.aliveRate / meme.aliveRate : null,
    },
    takeaways: [
      `Cohort alive-rate: ${pct(aliveShare)}${allDelta == null ? ' (first week of observation)' : ` (${allDelta >= 0 ? '+' : ''}${allDelta.toFixed(1)} pp WoW)`}`,
      best ? `${best.name} (${pct(best.aliveRate)}) leads sector survival` : 'Sector survival needs more classified tokens',
      meme ? `Meme survival (${pct(meme.aliveRate)}) ${best && (meme.aliveRate ?? 0) < (best.aliveRate ?? 0) ? 'trails' : 'leads'} the market` : 'Meme cohort still too small',
    ],
    curves: segments.map(({ key, label, list }) => ({ key, label, n: list.length, points: curve(list, now) })),
    launchpads,
    breakdown: combos,
    flow: {
      launchpads: [...tally(lp)].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
      dexes: [...tally(dx)].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
      states: [...tally(flowState)].map(([state, count]) => ({ state, count })).sort((a, b) => b.count - a.count),
      links: [...links.values()],
      total: rows.length,
    },
    week: {
      headline: direction ? `Survival ${direction}${best ? `, led by ${best.name}` : ''}; Meme ${meme && (meme.aliveRate ?? 0) < (aliveShare ?? 0) ? 'remains under pressure' : 'holds up'}.`
        : 'First week of observation: the cohort baseline is being recorded.',
      text: `${rows.length.toLocaleString('en-US')} launch-cohort tokens are tracked. ${pct(aliveShare)} still trade organically, ${pct(rate(rows, (s) => s === 'Zombie'))} trade like zombies and ${pct(rate(rows, (s) => s === 'Dormant'))} are dormant.${best && meme?.aliveRate ? ` ${best.name} tokens survive ${((best.aliveRate ?? 0) / meme.aliveRate).toFixed(1)}× more often than Meme tokens.` : ''}`,
      rows: weekRows,
    },
  };
}
