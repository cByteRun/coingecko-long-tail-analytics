import { randomUUID } from 'node:crypto';
import { desc, eq, sql } from 'drizzle-orm';
import { methodology as m } from '../../shared/methodology.ts';
import type { ResearchReport, ResearchSummary, TokenRow } from '../../shared/types.ts';
import { constants } from '../copy/narratives.ts';
import { join, say, sentence, slot, type Slots } from '../copy/render.ts';
import { db } from '../db/client.ts';
import { reports } from '../db/schema.ts';
import { latestSnapshot, rowsOf, snapshotNear, trendingSeries } from '../store.ts';
import { ageDays, day, launchCohort, segmentRates, share } from '../views/common.ts';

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
    d1: slot.pct(today.d1Survival), n: slot.count(today.d1Count),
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

  const watch = today.trending.filter((row) => row.state === 'Reviving' || (row.state === 'Alive' && row.score <= m.watchScore))
    .sort((a, b) => (b.metrics.priceChange24h ?? -Infinity) - (a.metrics.priceChange24h ?? -Infinity)).slice(0, 4)
    .map((row) => ({
      mint: row.mint, symbol: row.symbol, name: row.name, image: row.image, state: row.state,
      change: row.metrics.priceChange24h == null ? null : row.metrics.priceChange24h / 100,
      why: say('WATCH_ROW', 'report_watch', { ...constants, wallets_24h: slot.count(row.metrics.wallets.h24), score: slot.count(row.score) }, `${row.mint}|${seed}`) ?? row.reason,
    }));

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
      { label: 'D1 Survival Rate', value: today.d1Survival, format: 'pct', change: today.d1Survival != null && before?.d1Survival != null ? (today.d1Survival - before.d1Survival) * 100 : null, changeFormat: 'pp' },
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
    bottomLine,
    post: '',
    url: `/research/${id}`,
  };
  report.post = join([
    say('MKT_ZOMBIE_COUNT', 'report_dek', slots, seed) + '.',
    say('NOTE_ZOMBIE', 'x_post', {}, seed),
    say('ATTRIBUTION', 'x_post', slots, seed),
  ]);
  return report;
}

export async function createReport() {
  const report = await buildReport();
  if (!report) return null;
  const database = await db();
  await database.insert(reports).values({ id: report.id, asOf: new Date(report.asOf), payload: report });
  return report;
}

/** One immutable report per UTC day, written after the first snapshot of the day. */
export async function ensureDailyReport() {
  const database = await db();
  const [existing] = await database.select({ id: reports.id }).from(reports)
    .where(sql`${reports.asOf}::date = (now() at time zone 'utc')::date`).limit(1);
  return existing ? null : createReport();
}

export async function readReport(id?: string, until?: Date): Promise<ResearchReport | null> {
  const database = await db();
  const [row] = id
    ? await database.select().from(reports).where(eq(reports.id, id))
    : await database.select().from(reports).where(until ? sql`${reports.asOf} <= ${until}` : undefined).orderBy(desc(reports.asOf)).limit(1);
  return row ? correctArchivedCopy(row.payload as ResearchReport) : null;
}

/** Correct the original report wording while keeping its snapshot, counts and public link. */
export function correctArchivedCopy(report: ResearchReport): ResearchReport {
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
  const rows = await database.select().from(reports).orderBy(desc(reports.asOf)).limit(10);
  return rows.map((row) => {
    const { id, asOf, title, highlight, dek, tags } = correctArchivedCopy(row.payload as ResearchReport);
    return { id, asOf, title, highlight, dek, tags };
  });
}
