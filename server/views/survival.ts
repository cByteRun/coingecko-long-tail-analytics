import { methodology as m } from '../../shared/methodology.ts';
import { liquidityTrack } from './liquidity.ts';
import type { State, SurvivalStudy, TokenRow } from '../../shared/types.ts';
import { constants } from '../copy/narratives.ts';
import { format, join, lineKind, say, slot, type Slots } from '../copy/render.ts';
import { latestSnapshot, meta, outcomeTable, rowsOf, snapshotHistory, snapshotNear } from '../store.ts';
import { depthLine } from '../lifecycle/regime.ts';
import { dexName } from '../universe/pools.ts';
import { ageDays, day, isAlive, launchCohort, segmentRates, share } from './common.ts';

export interface CohortFilter { launchpad?: string; dex?: string; sector?: string; days?: number; age?: string }

const ages: Record<string, [number, number]> = { d0: [0, 1], d1: [1, 7], d7: [7, 30], d30: [30, 90], d90: [90, Infinity] };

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
  return [['D0+', 0], ['D1+', 1], ['D7+', 7], ['D30+', 30], ['D90+', 90]].map(([label, min]) => {
    const eligible = rows.filter((row) => (ageDays(row, now) ?? -1) >= (min as number));
    return { day: label as string, share: eligible.length >= m.curveMin ? share(eligible.filter((row) => isAlive(row.state)).length, eligible.length) : null };
  });
}

/** Launches at least each `cohortAges.days` old and how many read active (`aliveStates`): one age, one denominator. */
function byAge(rows: TokenRow[], now: number) {
  return m.cohortAges.days.map((days) => {
    const eligible = rows.filter((row) => (ageDays(row, now) ?? -1) >= days);
    return { days, n: eligible.length, active: eligible.filter((row) => isAlive(row.state)).length, enough: eligible.length >= m.cohortAges.min };
  });
}

export function launchpadAgeRows(rows: TokenRow[], now: number): SurvivalStudy['launchpadAges'] {
  return segmentRates(rows, (row) => row.launchpad).slice(0, 4)
    .map((row) => ({ name: row.name, ages: byAge(rows.filter((token) => token.launchpad === row.name), now) }));
}

export async function survival(filter: CohortFilter, snapshotId?: number): Promise<SurvivalStudy> {
  const snapshot = snapshotId === undefined ? await latestSnapshot() : (await snapshotHistory(snapshotId))[0] ?? null;
  const info = await meta(snapshot);
  const now = snapshot?.asOf.getTime() ?? Date.now();
  const all = snapshot ? launchCohort(await rowsOf(snapshot.id)) : [];
  const rows = apply(all, filter, now);
  const rate = (list: TokenRow[], test: (state: State) => boolean) => share(list.filter((row) => test(row.state)).length, list.length);
  const aliveShare = rate(rows, isAlive);
  const sectors = segmentRates(rows, (row) => row.sector, m.sectorMin.study).filter((row) => row.name !== 'Unclassified');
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

  const weekAgo = snapshot ? await snapshotNear(new Date(now - 7 * day), snapshot.asOf, m.compareWeekDays * day) : null;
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
  const seed = `${info.asOf ?? 'none'}|${JSON.stringify(filter)}`;
  const zombieShare = rate(rows, (state) => state === 'Zombie');
  const dormantShare = rate(rows, (state) => state === 'Dormant');
  const bestRatio = best?.aliveRate && meme?.aliveRate ? best.aliveRate / meme.aliveRate : null;
  const base: Slots = {
    ...constants,
    alive_share: slot.pct(aliveShare), zombie_share: slot.pct(zombieShare), dormant_share: slot.pct(dormantShare),
    launches: slot.count(rows.length), tracked: slot.count(rows.length), days: slot.count(filter.days ?? 90),
    delta_pp: slot.pp(allDelta), as_of: slot.time(info.asOf), snapshots: slot.count(info.snapshots),
    sector_min: slot.count(m.sectorMin.study),
  };
  const bestSlots: Slots = best ? { sector: slot.text(best.name), rate: slot.pct(best.aliveRate), n: slot.count(best.classified) } : {};
  const memeSlots: Slots = meme ? { rate: slot.pct(meme.aliveRate), n: slot.count(meme.classified), sector: slot.text(best?.name) } : {};
  const aliveSlot = slot.pct(aliveShare);
  const highlight = aliveSlot ? format(aliveSlot) : '';
  const body = join([
    say('COH_STATES', 'survival_body', base, seed),
    best && meme ? say('COH_SECTOR_VS_MEME', 'survival_body', {
      ...base, sector: slot.text(best.name), ratio: slot.x(bestRatio), sector_rate: slot.pct(best.aliveRate), sector_n: slot.count(best.classified),
      meme_rate: slot.pct(meme.aliveRate), meme_n: slot.count(meme.classified),
    }, seed) : null,
  ]);
  // Each takeaway carries its kind: a COV_ code reports missing data, so the screen draws it as a caveat.
  const memeCode = !meme ? 'COV_MEME_SMALL' : !best ? 'COH_MEME_ONLY' : (meme.aliveRate ?? 0) < (best.aliveRate ?? 0) ? 'COH_MEME_TRAILS' : 'COH_MEME_LEADS';
  const takeaways = ([
    [allDelta == null ? 'COV_FIRST_WEEK' : 'COH_ALIVE_WOW', base],
    [best ? 'COH_SECTOR_LEADS' : meme ? 'COV_ONLY_MEME' : 'COV_FEW_SECTORS', best ? { ...base, ...bestSlots } : base],
    [memeCode, meme ? { ...base, ...memeSlots } : base],
  ] as const).flatMap(([code, slots]): SurvivalStudy['takeaways'] => {
    const text = say(code, 'survival_takeaway', slots, seed);
    return text ? [{ text, kind: lineKind(code) }] : [];
  });
  const headline = allDelta == null
    ? say('COV_FIRST_WEEK', 'survival_week', base, seed)
    : join([say(allDelta >= 0 ? 'COH_WEEK_UP' : 'COH_WEEK_DOWN', 'survival_week', { ...base, delta_pp: slot.points(allDelta) }, seed),
      best ? say('COH_WEEK_LEADER', 'survival_week', { ...base, ...bestSlots }, seed) : null]);
  const limits = ['LIMIT_DATA', 'LIMIT_STATES', 'LIMIT_COVERAGE'].map((code) => say(code, 'survival_limit', base, seed)).filter((text): text is string => !!text);

  const outcomes = snapshot ? await outcomeTable(snapshot.asOf).catch(() => null) : null;
  return {
    meta: info,
    ...(outcomes ? { outcomes, depthText: depthLine(outcomes, seed) } : {}),
    insight: {
      aliveShare, zombieShare, dormantShare, launches: rows.length, days: filter.days ?? 90,
      bestSector: best?.name ?? null, bestRatio,
    },
    narrative: {
      headline: say('COH_ALIVE', 'survival_headline', { highlight: slot.text(highlight) }, seed) ?? '', highlight,
      body, points: [], notes: [],
    },
    takeaways,
    limits,
    curves: segments.map(({ key, label, list }) => ({ key, label, n: list.length, points: curve(list, now) })),
    launchpads,
    ages: byAge(rows, now),
    launchpadAges: launchpadAgeRows(rows, now),
    breakdown: combos,
    markers: snapshot ? await liquidityTrack(snapshot.asOf, await rowsOf(snapshot.id)) : null,
    flow: {
      launchpads: [...tally(lp)].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
      dexes: [...tally(dx)].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
      states: [...tally(flowState)].map(([state, count]) => ({ state, count })).sort((a, b) => b.count - a.count),
      links: [...links.values()],
      total: rows.length,
    },
    week: {
      headline: headline ?? '',
      text: join([say('COH_TRACKED', 'survival_week', base, seed), say('COH_STATES', 'survival_body', base, `${seed}|week`)]),
      rows: weekRows,
    },
  };
}
