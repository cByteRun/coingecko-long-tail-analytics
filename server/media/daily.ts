import { probeExit } from '../exit.ts';
import { marketRead } from '../copy/read.ts';
import { randomUUID } from 'node:crypto';
import { desc, eq, sql } from 'drizzle-orm';
import { methodology as m } from '../../shared/methodology.ts';
import type { LifecycleRead, ResearchReport, ResearchSummary, ResearchUpdate, TokenRow } from '../../shared/types.ts';
import { cleanArchivedEvidence, constants } from '../copy/narratives.ts';
import { join, say, sentence, slot, type Slots } from '../copy/render.ts';
import { db } from '../db/client.ts';
import { reports } from '../db/schema.ts';
import { dataChanged, latestSnapshot, lifecycleMoves, recentTransitions, rowsOf, snapshotAt, snapshotNear, trendingSeries } from '../store.ts';
import { pickWatch, watchCoverage, watchLens, watchRow } from '../copy/watch.ts';
import { ageDays, day, launchCohort, segmentRates, share } from '../views/common.ts';
import { launchpadAgeRows } from '../views/survival.ts';

export async function editionLaunchpads(report: ResearchReport) {
  const snapshot = await snapshotAt(new Date(report.asOf));
  if (snapshot?.asOf.toISOString() !== report.asOf) return undefined;
  return launchpadAgeRows(launchCohort(await rowsOf(snapshot.id)).filter((row) => row.state !== 'Unknown'), snapshot.asOf.getTime());
}

const sum = (rows: TokenRow[], pick: (row: TokenRow) => number | null) => rows.reduce((total, row) => total + (pick(row) ?? 0), 0);

function aggregates(rows: TokenRow[], now: number) {
  const trending = rows.filter((row) => row.trendingRank != null);
  const cohort = launchCohort(rows);
  const d1 = cohort.filter((row) => {
    const age = ageDays(row, now);
    return age != null && age >= 1 && age < 2 && row.state !== 'Unknown';
  });
  return {
    trending,
    zombies: trending.filter((row) => row.state === 'Zombie').length,
    reserve: sum(trending, (row) => row.metrics.reserveUsd),
    volume: sum(trending, (row) => row.metrics.volume.h24),
    wallets: sum(trending, (row) => row.metrics.wallets.h24),
    newTokens: cohort.filter((row) => (ageDays(row, now) ?? Infinity) <= 1).length,
    d1Survival: d1.length >= m.d1Min ? share(d1.filter((row) => row.state !== 'Dormant').length, d1.length) : null,
    unknown: trending.filter((row) => row.state === 'Unknown').length,
    d1Count: d1.length,
    d1Trading: d1.filter((row) => row.state !== 'Dormant').length,
  };
}

export async function buildReport(): Promise<ResearchReport | null> {
  const snapshot = await latestSnapshot();
  if (!snapshot) return null;
  const now = snapshot.asOf.getTime();
  const rows = await rowsOf(snapshot.id);
  const today = aggregates(rows, now);
  if (!today.trending.length) return null;
  const earlier = await snapshotNear(new Date(now - day), snapshot.asOf, m.compareDayHours * 3600000);
  const before = earlier ? aggregates(await rowsOf(earlier.id), earlier.asOf.getTime()) : null;
  const zShare = today.zombies / today.trending.length;
  const zPrev = before?.trending.length ? before.zombies / before.trending.length : null;
  const zDelta = zPrev == null ? null : (zShare - zPrev) * 100;
  const id = randomUUID();

  const zombieRows = today.trending.filter((row) => row.state === 'Zombie');
  const signalCounts = new Map<string, number>();
  for (const row of zombieRows) for (const signal of row.signals) if (signal.hit) signalCounts.set(signal.label, (signalCounts.get(signal.label) ?? 0) + 1);
  const [topSignal, topSignalCount] = [...signalCounts].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  const sectorRates = segmentRates(rows, (row) => row.sector)
    .filter((row) => row.name !== 'Unclassified' && row.classified >= m.sectorMin.report && row.aliveRate != null)
    .map((row) => ({ name: row.name, n: row.classified, rate: row.aliveRate! }))
    .sort((a, b) => b.rate - a.rate);

  const seed = snapshot.asOf.toISOString();
  const high = zShare >= m.zombieShareHigh;
  const frame = high ? 'MKT_ZOMBIE_SHARE_HIGH' : 'MKT_ZOMBIE_SHARE_LOW';
  const slots: Slots = {
    ...constants,
    zombies: slot.count(today.zombies), trending: slot.count(today.trending.length), share: slot.pct(zShare),
    below: slot.count(today.trending.length - today.zombies), unknown: slot.count(today.unknown),
    reserve_usd: slot.usd(today.reserve), volume_usd: slot.usd(today.volume),
    delta_pp: slot.points(zDelta), as_of: slot.time(snapshot.asOf),
    top_signal: slot.text(topSignal?.toLowerCase()), top_signal_count: slot.count(topSignalCount || null),
    turnover: slot.x(today.reserve > 0 ? today.volume / today.reserve : null),
    d1: slot.pct(today.d1Survival), d1_k: slot.count(today.d1Survival == null ? null : today.d1Trading), n: slot.count(today.d1Count),
  };
  const highlight = say('MKT_HIGHLIGHT', 'report_highlight', slots, seed)!;
  const title = say(frame, 'report_title', { ...slots, highlight: slot.text(highlight) }, seed)!;
  const deltaCode = zDelta == null ? null : zDelta >= 0 ? 'MKT_ZOMBIE_SHARE_UP' : 'MKT_ZOMBIE_SHARE_DOWN';
  const dek = join([
    sentence([say('MKT_ZOMBIE_COUNT', 'report_dek', slots, seed), deltaCode && say(deltaCode, 'report_dek', slots, seed)]),
    say('MKT_BELOW_THRESHOLD', 'report_dek', slots, seed),
    say('MKT_SCOPE', 'report_dek', {}, seed),
  ]);
  const leader = sectorRates[0];
  const evidenceLine = (code: string, extra: Slots = {}) => say(code, 'report_evidence', { ...slots, ...extra }, seed);
  const change = (now: number, before: number | undefined) => (before ? now / before - 1 : null);

  const watch = pickWatch(today.trending).map((row) => watchRow(row, today.trending, snapshot.asOf,
    say('WATCH_ROW', 'report_watch', { ...constants, wallets_24h: slot.count(row.metrics.wallets.h24), score: slot.count(row.score) }, `${row.mint}|${seed}`) ?? row.reason));

  const whatHappened = join([
    sentence([say('MKT_WHAT', 'report_body', slots, seed), say('MKT_TOP_SIGNAL', 'report_body', slots, seed)]),
    say('MKT_LIQUIDITY', 'report_body', slots, seed),
  ]);
  const whyItMatters = join([
    say(frame, 'report_why', slots, seed),
    leader ? say('COH_SECTOR_LEADS', 'report_why', { sector: slot.text(leader.name), rate: slot.pct(leader.rate), n: slot.count(leader.n) }, seed) : null,
  ]);
  const bottomLine = say(frame, 'report_bottom_line', slots, seed) ?? '';
  const words = [title, dek, whatHappened, whyItMatters, bottomLine].join(' ').split(/\s+/).length;
  const report: ResearchReport = {
    id, asOf: snapshot.asOf.toISOString(), title, highlight, dek,
    tags: ['Solana', 'Zombie Detector', ...(high ? ['Zombie Attention'] : []), ...(leader ? [leader.name] : [])],
    readMinutes: Math.max(1, Math.ceil(words / 200)),
    kpis: [
      { label: 'Trending Liquidity', value: today.reserve, format: 'usd', change: change(today.reserve, before?.reserve), changeFormat: 'pct' },
      { label: 'Trending Volume (24h)', value: today.volume, format: 'usd', change: change(today.volume, before?.volume), changeFormat: 'pct' },
      { label: 'Active Wallets (24h, by pool)', value: today.wallets, format: 'count', change: change(today.wallets, before?.wallets), changeFormat: 'pct' },
      { label: 'New Tokens (24h)', value: today.newTokens, format: 'count', change: change(today.newTokens, before?.newTokens), changeFormat: 'pct' },
      { label: 'Day-old launches trading', value: today.d1Survival, format: 'pct', change: today.d1Survival != null && before?.d1Survival != null ? (today.d1Survival - before.d1Survival) * 100 : null, changeFormat: 'pp' },
    ],
    series: await trendingSeries(new Date(now - 7 * day)),
    whatHappened,
    whyItMatters,
    evidence: [
      { label: 'Zombie share:', text: sentence([evidenceLine('EV_ZOMBIE_SHARE'), zDelta == null ? null : evidenceLine('EV_CHANGE', { change: slot.pp(zDelta) })]) ?? '' },
      { label: 'Liquidity:', text: sentence([evidenceLine('EV_LIQUIDITY'), before ? evidenceLine('EV_CHANGE', { change: slot.change(change(today.reserve, before.reserve)) }) : null]) ?? '' },
      { label: 'Turnover:', text: evidenceLine('EV_TURNOVER') ?? '' },
      { label: 'Launch survival:', text: (today.d1Survival == null ? evidenceLine('COV_D1_PENDING') : evidenceLine('EV_D1')) ?? '' },
    ].filter((item) => item.text),
    watch,
    watchCoverage: watchCoverage(today.trending, snapshot.asOf),
    bottomLine,
    post: '',
    url: `/research/${id}`,
  };
  report.read = await editionRead(today.trending, snapshot.asOf);
  report.post = join([
    say('MKT_ZOMBIE_COUNT', 'report_dek', slots, seed) + '.',
    say('NOTE_ZOMBIE', 'x_post', {}, seed),
    say('ATTRIBUTION', 'x_post', slots, seed),
  ]);
  return report;
}

/** Market read of an edition: moves of its trending tokens in the 24h before its snapshot. */
async function editionRead(trending: TokenRow[], asOf: Date): Promise<LifecycleRead> {
  const seed = asOf.toISOString();
  const now = asOf.getTime();
  const mints = new Set(trending.map((row) => row.mint));
  // Counts use the latest classified move per token, as the Market Pulse brief does.
  const counted = (await lifecycleMoves(new Date(now - day), asOf)).filter((move) => mints.has(move.mint));
  const moves = (await recentTransitions(400, new Date(now - day), undefined, asOf, true)).filter((move) => mints.has(move.mint));
  const into = (state: string) => counted.filter((move) => move.to === state).length;
  const what = say(counted.length ? 'BRIEF_MOVES' : 'BRIEF_QUIET', 'pulse_brief', {
    since: slot.time(new Date(now - day)), moved: slot.count(counted.length),
    zombie_in: slot.count(into('Zombie')), reviving_in: slot.count(into('Reviving')), dormant_in: slot.count(into('Dormant')),
  }, seed) ?? '';
  return marketRead(trending, moves, counted, what, seed);
}

/** Editions stored before the market read existed get it rendered on request from their own snapshot. */
export async function withRead(report: ResearchReport): Promise<ResearchReport> {
  if (report.read) return report;
  const snapshot = await snapshotAt(new Date(report.asOf));
  if (!snapshot || snapshot.asOf.toISOString() !== report.asOf) return report;
  const trending = (await rowsOf(snapshot.id)).filter((row) => row.trendingRank != null);
  return trending.length ? { ...report, read: await editionRead(trending, snapshot.asOf) } : report;
}

export async function createReport() {
  const report = await buildReport();
  if (!report) return null;
  const database = await db();
  // One edition per snapshot: a second request for the same snapshot returns the edition already written.
  const [existing] = await database.select().from(reports).where(eq(reports.asOf, new Date(report.asOf))).limit(1);
  if (existing) return existing.payload as ResearchReport;
  await database.insert(reports).values({ id: report.id, asOf: new Date(report.asOf), payload: report });
  await dataChanged();
  return report;
}

/** Immutable editions: a new one is written when the latest is `reportEditionHours` older than the newest snapshot. */
export async function ensureDailyReport() {
  const [database, snapshot] = await Promise.all([db(), latestSnapshot()]);
  if (!snapshot) return null;
  const [latest] = await database.select({ asOf: reports.asOf }).from(reports).orderBy(desc(reports.asOf)).limit(1);
  if (latest && snapshot.asOf.getTime() - latest.asOf.getTime() < m.reportEditionHours * 3600000) return null;
  return createReport();
}

const tokenRef = (row: TokenRow) => ({ mint: row.mint, symbol: row.symbol, name: row.name, image: row.image });

/**
 * What changed after publication, read from the snapshots stored since. The report itself stays as published;
 * this block is rendered on request with the newest snapshot as its seed.
 */
export async function reportUpdate(report: ResearchReport): Promise<ResearchUpdate | null> {
  const [then, latest] = await Promise.all([snapshotAt(new Date(report.asOf)), latestSnapshot()]);
  if (!then || !latest) return null;
  const database = await db();
  const [newer] = await database.select({ id: reports.id, asOf: reports.asOf }).from(reports)
    .where(sql`${reports.asOf} > ${then.asOf}`).orderBy(desc(reports.asOf)).limit(1);
  const base = { newer: newer ? { id: newer.id, asOf: newer.asOf.toISOString() } : null };
  if (latest.id === then.id || latest.asOf <= then.asOf) {
    return { asOf: then.asOf.toISOString(), snapshots: 0, zombies: { before: 0, beforeN: 0, after: 0, afterN: 0 }, entered: [], left: [], watch: {},
      ...base, text: [say('UPD_NONE', 'report_update', {}, report.id) ?? ''].filter(Boolean) };
  }
  const [before, after] = await Promise.all([rowsOf(then.id), rowsOf(latest.id, latest.asOf)]);
  const beforeTrending = before.filter((row) => row.trendingRank != null);
  const afterTrending = after.filter((row) => row.trendingRank != null);
  const byMintThen = new Map(before.map((row) => [row.mint, row]));
  const byMintNow = new Map(after.map((row) => [row.mint, row]));
  const stateNow = new Map(after.map((row) => [row.mint, row.state]));
  const zombieThen = beforeTrending.filter((row) => row.state === 'Zombie');
  const entered = afterTrending.filter((row) => row.state === 'Zombie' && byMintThen.get(row.mint)?.state !== 'Zombie');
  const left = zombieThen.filter((row) => stateNow.has(row.mint) && stateNow.get(row.mint) !== 'Zombie')
    .map((row) => ({ ...tokenRef(row), now: stateNow.get(row.mint)! }));
  const candidate = [...entered, ...left.map((row) => byMintNow.get(row.mint)!)].find((row) => {
    const previous = byMintThen.get(row.mint);
    return previous && previous.state !== 'Unknown' && row.state !== 'Unknown' && previous.state !== row.state;
  });
  const spotlight = candidate ? {
    ...tokenRef(candidate), before: byMintThen.get(candidate.mint)!.state, now: candidate.state,
    reason: candidate.why, reserveUsd: candidate.metrics.reserveUsd, reference: probeExit(candidate.metrics.reserveUsd),
  } : undefined;
  const watch = Object.fromEntries(report.watch.map((row) => [row.mint, stateNow.get(row.mint) ?? null]));
  const reread = report.watch.filter((row) => watch[row.mint] != null);
  const kept = reread.filter((row) => watch[row.mint] === row.state).length;
  const zombies = { before: zombieThen.length, beforeN: beforeTrending.length, after: afterTrending.filter((row) => row.state === 'Zombie').length, afterN: afterTrending.length };
  const seed = `${report.id}|${latest.asOf.toISOString()}`;
  const slots: Slots = {
    snapshots: slot.count(then.later), now: slot.time(latest.asOf),
    before: slot.count(zombies.before), before_n: slot.count(zombies.beforeN), after: slot.count(zombies.after), after_n: slot.count(zombies.afterN),
    entered: slot.count(entered.length), left: slot.count(left.length),
    kept: slot.count(kept), n: slot.count(reread.length || null),
  };
  return {
    asOf: latest.asOf.toISOString(), snapshots: then.later, zombies, entered: entered.map(tokenRef), left, watch, watchStability: { kept, observed: reread.length }, spotlight, ...base,
    text: ['UPD_ZOMBIE', 'UPD_MOVES', 'UPD_WATCH'].map((code) => say(code, 'report_update', slots, seed)).filter((line): line is string => !!line),
  };
}

export async function readReport(id?: string, until?: Date): Promise<ResearchReport | null> {
  const database = await db();
  const [row] = id
    ? await database.select().from(reports).where(eq(reports.id, id))
    : await database.select().from(reports).where(until ? sql`${reports.asOf} <= ${until}` : undefined).orderBy(desc(reports.asOf)).limit(1);
  return row ? withLens(correctArchivedCopy(row.payload as ResearchReport)) : null;
}

/**
 * Editions written before v0.9 stored no watch lens. It is rebuilt from the edition's own snapshot, so the rows,
 * their order and the snapshot stay as published; a token missing from that snapshot keeps no lens.
 */
async function withLens(report: ResearchReport): Promise<ResearchReport> {
  const snapshot = await snapshotAt(new Date(report.asOf));
  if (!snapshot || snapshot.asOf.toISOString() !== report.asOf) return report;
  if (report.watchCoverage && report.watch.every((row) => row.lens)) return { ...report, snapshotId: snapshot.id };
  const trending = (await rowsOf(snapshot.id)).filter((row) => row.trendingRank != null);
  const byMint = new Map(trending.map((row) => [row.mint, row]));
  return {
    ...report,
    snapshotId: snapshot.id,
    watchCoverage: report.watchCoverage ?? watchCoverage(trending, snapshot.asOf),
    watch: report.watch.map((row) => {
      const token = byMint.get(row.mint);
      return row.lens || !token ? row : { ...row, lens: watchLens(token, trending, snapshot.asOf) };
    }),
  };
}

/** Correct the original report wording while keeping its snapshot, counts and public link. */
export function correctArchivedCopy(report: ResearchReport): ResearchReport {
  report = {
    ...report,
    dek: cleanArchivedEvidence(report.dek),
    post: cleanArchivedEvidence(report.post),
    whatHappened: cleanArchivedEvidence(report.whatHappened),
    whyItMatters: cleanArchivedEvidence(report.whyItMatters),
    bottomLine: cleanArchivedEvidence(report.bottomLine),
    watch: report.watch.map((row) => ({ ...row, why: cleanArchivedEvidence(row.why) })),
    read: report.read && { ...report.read, notices: report.read.notices.map(cleanArchivedEvidence).filter(Boolean) },
  };
  if (!/still trade organically across/i.test(report.dek)) return report;
  const summary = report.dek.split(/\s+(?=[\d.]+% still trade organically across)/i)[0];
  const counts = /^(\d[\d,]*) of (\d[\d,]*) trending Solana tokens/.exec(summary);
  const below = counts ? Number(counts[2].replaceAll(',', '')) - Number(counts[1].replaceAll(',', '')) : null;
  const scope = say('MKT_SCOPE', 'report_dek', {}, report.asOf)!;
  return {
    ...report,
    title: say('MKT_ZOMBIE_SHARE_LOW', 'report_title', { highlight: slot.text(report.highlight) }, report.asOf)!,
    tags: report.tags.filter((tag) => tag !== 'Broad Trading'),
    dek: join([summary, say('MKT_BELOW_THRESHOLD', 'report_dek', { below: slot.count(below) }, report.asOf), scope]),
    whyItMatters: scope,
    bottomLine: summary,
  };
}

export async function listReports(): Promise<ResearchSummary[]> {
  const database = await db();
  // Earlier builds could write two editions for one snapshot; the library shows the first of each.
  const rows = (await database.execute<{ payload: ResearchReport }>(sql`
    select payload from (select distinct on (as_of) as_of, payload from reports order by as_of desc, (payload->>'id')) editions
    order by as_of desc limit 12`)).rows;
  return rows.map((row) => {
    const { id, asOf, title, highlight, dek, tags } = correctArchivedCopy(row.payload as ResearchReport);
    return { id, asOf, title, highlight, dek, tags };
  });
}
