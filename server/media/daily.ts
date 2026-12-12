import { randomUUID } from 'node:crypto';
import { desc, eq, sql } from 'drizzle-orm';
import type { ResearchReport, ResearchSummary, TokenRow } from '../../shared/types.ts';
import { db } from '../db/client.ts';
import { reports } from '../db/schema.ts';
import { latestSnapshot, rowsOf, snapshotNear, trendingSeries } from '../store.ts';
import { ageDays, day, isAlive, launchCohort, share } from '../views/common.ts';

const usd = (value: number) => '$' + new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(value);
const pct = (value: number | null, digits = 0) => (value == null ? 'n/a' : `${(value * 100).toFixed(digits)}%`);
const signed = (value: number | null) => (value == null ? '' : `${value >= 0 ? '+' : ''}${(value * 100).toFixed(1)}%`);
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
    d1Survival: d1.length >= 3 ? share(d1.filter((row) => row.state !== 'Dormant').length, d1.length) : null,
    alive: share(trending.filter((row) => isAlive(row.state)).length, trending.length),
  };
}

const change = (now: number, before: number | undefined) => (before ? now / before - 1 : null);

export async function buildReport(): Promise<ResearchReport | null> {
  const snapshot = await latestSnapshot();
  if (!snapshot) return null;
  const now = snapshot.asOf.getTime();
  const rows = await rowsOf(snapshot.id);
  const today = aggregates(rows, now);
  if (!today.trending.length) return null;
  const earlier = await snapshotNear(new Date(now - day), snapshot.asOf);
  const before = earlier ? aggregates(await rowsOf(earlier.id), earlier.asOf.getTime()) : null;
  const zShare = today.zombies / today.trending.length;
  const zPrev = before?.trending.length ? before.zombies / before.trending.length : null;
  const zDelta = zPrev == null ? null : (zShare - zPrev) * 100;
  const id = randomUUID();

  const zombieRows = today.trending.filter((row) => row.state === 'Zombie');
  const signalCounts = new Map<string, number>();
  for (const row of zombieRows) for (const signal of row.signals) if (signal.hit) signalCounts.set(signal.label, (signalCounts.get(signal.label) ?? 0) + 1);
  const [topSignal, topSignalCount] = [...signalCounts].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  const sectors = new Map<string, TokenRow[]>();
  for (const row of rows) if (row.sector !== 'Unclassified') sectors.set(row.sector, [...(sectors.get(row.sector) ?? []), row]);
  const sectorRates = [...sectors].filter(([, list]) => list.length >= 5)
    .map(([name, list]) => ({ name, rate: share(list.filter((row) => isAlive(row.state)).length, list.length) ?? 0 }))
    .sort((a, b) => b.rate - a.rate);

  const watch = today.trending.filter((row) => row.state === 'Reviving' || (row.state === 'Alive' && row.score <= 1))
    .sort((a, b) => (b.metrics.priceChange24h ?? -Infinity) - (a.metrics.priceChange24h ?? -Infinity)).slice(0, 4)
    .map((row) => ({
      mint: row.mint, symbol: row.symbol, name: row.name, image: row.image, state: row.state,
      change: row.metrics.priceChange24h == null ? null : row.metrics.priceChange24h / 100,
      why: `${(row.metrics.wallets.h24 ?? 0).toLocaleString('en-US')} wallets, ${row.score}/5 zombie signals`,
    }));

  const highlight = `${Math.round(zShare * 100)}% of Trending Pools`;
  const title = zShare >= 0.25
    ? `Zombie Attention: ${highlight} Trade on a Narrow Base of Wallets`
    : `Solana Trends Hold Up: Only ${highlight} Trade Like Zombies`;
  const report: ResearchReport = {
    id, asOf: snapshot.asOf.toISOString(), title, highlight,
    dek: `${today.zombies} of ${today.trending.length} trending Solana tokens show at least 3 of 5 zombie signals${zDelta == null ? '' : `, ${zDelta >= 0 ? 'up' : 'down'} ${Math.abs(zDelta).toFixed(1)} pp from yesterday`}. ${pct(today.alive)} still trade organically across ${usd(today.reserve)} of pool liquidity.`,
    tags: ['Solana', 'Zombie Detector', 'Trending', 'Lifecycle'],
    readMinutes: 4,
    kpis: [
      { label: 'Trending Liquidity', value: today.reserve, format: 'usd', change: change(today.reserve, before?.reserve), changeFormat: 'pct' },
      { label: 'Trending Volume (24h)', value: today.volume, format: 'usd', change: change(today.volume, before?.volume), changeFormat: 'pct' },
      { label: 'Active Wallets (24h, by pool)', value: today.wallets, format: 'count', change: change(today.wallets, before?.wallets), changeFormat: 'pct' },
      { label: 'New Tokens (24h)', value: today.newTokens, format: 'count', change: change(today.newTokens, before?.newTokens), changeFormat: 'pct' },
      { label: 'D1 Survival Rate', value: today.d1Survival, format: 'pct', change: today.d1Survival != null && before?.d1Survival != null ? (today.d1Survival - before.d1Survival) * 100 : null, changeFormat: 'pp' },
    ],
    series: await trendingSeries(new Date(now - 7 * day)),
    whatHappened: `CoinGecko lists ${today.trending.length} trending Solana tokens in this snapshot. Token Pulse ran every one through the Zombie Detector: ${today.zombies} (${pct(zShare)}) show at least 3 of 5 signals of activity that a narrow circle of wallets keeps alive${topSignal ? `, most often "${topSignal.toLowerCase()}" (${topSignalCount} tokens)` : ''}. Trending pools hold ${usd(today.reserve)} of liquidity against ${usd(today.volume)} of 24h volume.`,
    whyItMatters: `Trending lists measure attention, not demand. When ${pct(zShare)} of the list trades on repeated wallets and thin liquidity, a buyer following the list is likely to meet a market that cannot absorb an exit. ${sectorRates[0] ? `${sectorRates[0].name} tokens keep the highest alive-rate today (${pct(sectorRates[0].rate)}).` : ''}`,
    evidence: [
      { label: 'Zombie share:', text: `${today.zombies} of ${today.trending.length} trending tokens (${pct(zShare, 1)})${zDelta == null ? '' : `, ${zDelta >= 0 ? '+' : ''}${zDelta.toFixed(1)} pp vs yesterday`}.` },
      { label: 'Liquidity:', text: `${usd(today.reserve)} across trending pools${before ? ` (${signed(change(today.reserve, before.reserve))} vs yesterday)` : ''}.` },
      { label: 'Turnover:', text: `${usd(today.volume)} traded in 24h, ${(today.volume / Math.max(today.reserve, 1)).toFixed(1)}× the pooled liquidity.` },
      { label: 'Launch survival:', text: today.d1Survival == null ? 'D1 survival appears once the launch cohort is a day old.' : `${pct(today.d1Survival, 1)} of day-old launches still trade.` },
    ],
    watch,
    bottomLine: zShare >= 0.25
      ? `Treat the trending list as a starting point, not a signal: check wallets and liquidity before you follow the hype.`
      : `Most trending markets are backed by broad trading today, a healthier setup than a list dominated by zombies.`,
    post: '',
    url: `/research/${id}`,
  };
  report.post = `${today.zombies} of ${today.trending.length} trending Solana tokens are trading like zombies today (${pct(zShare)}). Narrow wallets, thin liquidity, little real demand.\n\nData: @coingecko onchain API · Token Pulse`;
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

export async function readReport(id?: string): Promise<ResearchReport | null> {
  const database = await db();
  const [row] = id
    ? await database.select().from(reports).where(eq(reports.id, id))
    : await database.select().from(reports).orderBy(desc(reports.asOf)).limit(1);
  return (row?.payload as ResearchReport) ?? null;
}

export async function listReports(): Promise<ResearchSummary[]> {
  const database = await db();
  const rows = await database.select().from(reports).orderBy(desc(reports.asOf)).limit(10);
  return rows.map((row) => {
    const { id, asOf, title, highlight, dek, tags } = row.payload as ResearchReport;
    return { id, asOf, title, highlight, dek, tags };
  });
}
