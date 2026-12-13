import { EvidencePath } from '@/components/path';
import { GoldenHoldCard } from '@/components/golden';
import { DurabilityChip } from '@/components/durability';
import { LoadingPanel } from '@/components/loading';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { ArrowRight, Bookmark, CalendarDays, CheckCircle2, Download, FileText, Share2, Sparkles, Cpu, Smile, Layers, Gamepad2, Users, Database, Rocket, Search } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import type { Pulse, PulseScope, SegmentRate, State } from '@shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Attribution, Emphasis, MarkLegend, Empty, Finding, Findings, InfoTip, InsightArt, PageHeader, SolanaMark, StateBadge, TokenAvatar, stateColor, stateIcon, Marked } from '@/components/common';
import { methodology } from '@shared/methodology';
import { usePulse } from '@/lib/api';
import { readLastVisit, writeLastVisit } from '@/lib/saved';
import { cn } from '@/lib/utils';
import { LifecycleReadCard } from '@/components/read';
import { age, count, date, dateTime, pct, pp, time, usd } from '@/lib/format';
import { GradeChip, GradeDefinition, GradedAvatar } from '@/components/watch';
import { ShareDialog } from './ShareDialog';
import { ControlsCard, MoveConfirmCard } from '@/components/checks';


export function DateChip({ asOf }: { asOf: string | null }) {
  return <span className="flex h-10 items-center gap-2 rounded-lg border bg-card/70 px-3 text-[13px]"><CalendarDays className="size-4" />
    {asOf ? `${date(asOf)} · ${time(asOf)} UTC` : 'Collecting first snapshot'}</span>;
}

function SnapshotPicker({ asOf, snapshots, snapshot, onSelect }: { asOf: string | null; snapshots: Pulse['snapshots']; snapshot?: string; onSelect: (value: string) => void }) {
  return (
    <Select value={snapshot ?? 'latest'} onValueChange={onSelect} disabled={!snapshots.length}>
      <SelectTrigger aria-label="Snapshot date" className="h-10 min-w-[190px] bg-card/70"><CalendarDays className="size-4" />
        <span>{asOf ? `${date(asOf)} · ${time(asOf)} UTC` : 'Choose snapshot'}</span>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="latest">Latest snapshot</SelectItem>
        {snapshots.map((item) => <SelectItem key={item.id} value={String(item.id)}>{dateTime(item.asOf)} UTC</SelectItem>)}
      </SelectContent>
    </Select>
  );
}


const briefLabel: Partial<Record<State, string>> = {
  Zombie: 'Reached Zombie', Reviving: 'Turned Reviving', Declining: 'Turned Declining', Dormant: 'Went Dormant', Alive: 'Turned Alive',
};

/** Market Pulse hero: today's finding, the lifecycle moves of the last 24h and the next step. Every sentence comes from the API. */
function DailyBrief({ data, onShare, snapshot }: { data: Pulse; onShare: () => void; snapshot?: string }) {
  const sourceSnapshot = data.snapshots.find((entry) => entry.asOf === data.meta.asOf)?.id;
  const { share, previousShare } = data.insight;
  const { headline, highlight, body } = data.narrative;
  const watchScope = data.scope === 'watch';
  const order: State[] = watchScope ? ['Alive', 'Reviving'] : ['Zombie', 'Reviving', 'Declining', 'Dormant', 'Alive'];
  const moves = order.map((state) => data.brief?.into.find((item) => item.state === state) ?? { state, count: 0 });
  // The newest move a later snapshot has read again, so the finding and its outcome sit together; else the newest move.
  const latest = data.latestMove ?? null;
  const move = latest?.move ?? data.featuredTransition;
  const view = new URLSearchParams();
  if (snapshot) view.set('snapshot', snapshot);
  if (data.scope !== 'trending') view.set('scope', data.scope);
  const transitionPath = `/pulse${view.size ? `?${view}` : ''}#transitions`;
  return (
    <section aria-labelledby="daily-brief" className="brief-hero signal-enter grid gap-6 p-4 sm:p-6 min-[1300px]:grid-cols-[minmax(0,1fr)_minmax(380px,470px)]">
      <InsightArt from="CoinGecko snapshot" to="Daily brief" className="insight-art-hero" />
      <div className="relative flex min-w-0 flex-col">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] font-medium">
          <span className="live-dot" aria-hidden="true" />
          <span className="text-primary">Which Solana tokens changed state, why, and did yesterday’s signals hold?</span>
          <span className="text-muted-foreground">{date(data.meta.asOf!)} · {time(data.meta.asOf!)} UTC</span>
          <span className="rounded-full border border-ring/40 bg-ring/10 px-2 py-0.5 text-[11.5px] text-foreground/90">{count(data.insight.total)} {watchScope ? "snapshot watchlist tokens" : data.scope === "trending" ? "CoinGecko trending tokens" : "observed tokens"}</span>
        </p>
        <h1 id="daily-brief" className="brief-title mt-3">{watchScope ? 'Snapshot Watchlist' : <Emphasis text={headline} highlight={highlight} />}</h1>
        <p className="mt-3 max-w-[78ch] text-[14.5px] leading-relaxed text-foreground/85">{watchScope ? 'Review lifecycle moves among the tokens on this snapshot’s watchlist.' : <Marked text={body} />}</p>
        {move && <section aria-label="Inspected transition" className="mt-4 rounded-xl border border-primary/30 bg-background/65 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <h2 className="font-semibold text-primary">{latest ? 'A move and what became of it' : 'Latest transition in this view'}</h2>
            <time dateTime={move.at} className="text-muted-foreground">{dateTime(move.at)} UTC</time>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <TokenAvatar image={move.image} mint={move.mint} symbol={move.symbol} size={32} />
              <span className="min-w-0 break-words"><strong className="block text-sm">{move.symbol.toUpperCase()}</strong><span className="block text-xs text-muted-foreground">{move.name}</span></span>
            </div>
            <div className="inline-flex flex-wrap items-center gap-1.5">
              <StateBadge state={move.from} icon /><ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true" /><StateBadge state={move.to} icon />
            </div>
            {latest && <DurabilityChip level={latest.durability.level} />}
          </div>
          <div className={cn('mt-2.5 grid gap-2', latest && 'sm:grid-cols-2')}>
            {move.reason && <div className="text-[12.5px] leading-relaxed text-foreground/85"><p className="text-[10.5px] font-semibold tracking-[.08em] text-muted-foreground uppercase">Why it was recorded</p><Marked text={move.reason} /></div>}
            {latest && <div className="text-[12.5px] leading-relaxed text-foreground/85"><p className="text-[10.5px] font-semibold tracking-[.08em] text-muted-foreground uppercase">What became of it</p><Marked text={latest.durability.text[1] ?? latest.durability.text[0]} /></div>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
            <Button asChild size="sm"><Link to={`/autopsy/${move.mint}#move-verdict`}><Search /> Inspect transition</Link></Button>
            <EvidencePath mint={move.mint} />
          </div>
        </section>}
        {data.research && <div className="mt-2 flex flex-wrap gap-x-3">
          <Button asChild size="sm" variant="ghost"><Link to={`/research/${data.research.id}`}><FileText /> Read Daily Research</Link></Button>
          <Button size="sm" variant="ghost" onClick={onShare}><Share2 /> Share the brief</Button>
        </div>}
      </div>
      <div className="relative flex min-w-0 flex-col gap-3 rounded-xl border bg-background/55 p-4 backdrop-blur-sm">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[14px] font-semibold">{data.brief?.sinceVisit ? 'Since your last visit' : 'Lifecycle moves · last 24h'}
            {data.brief && <span className="block text-[11.5px] font-normal text-muted-foreground">from {dateTime(data.brief.since)} UTC</span>}</h2>
          <Link to={transitionPath} className="text-[12px] font-medium text-primary hover:underline">Market transitions ↓</Link>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {!watchScope && <div className="col-span-2 flex flex-col justify-between rounded-lg border border-zombie/40 bg-zombie/10 px-3 py-2.5 sm:col-span-1">
            <span className="text-[11.5px] text-foreground/80">Zombie share</span>
            <span className="text-[24px] leading-tight font-bold num">{pct(share, 1)}</span>
            <span className="text-[11px] text-muted-foreground num">{previousShare == null ? 'No snapshot a day old yet' : `${pct(previousShare, 1)} a day earlier`}</span>
          </div>}
          {moves.map(({ state, count: value }) => {
            const Icon = stateIcon[state];
            return (
              <Link key={state} to={data.brief && sourceSnapshot !== undefined
                ? screenerPath(data.scope, undefined, String(sourceSnapshot), true, { since: data.brief.since, to: state })
                : screenerPath(data.scope, state, snapshot, true)} className="group flex flex-col rounded-lg border bg-card/70 px-3 py-2.5 transition-colors hover:border-primary/45">
                <span className="flex items-center gap-1.5 text-[11.5px] text-foreground/80"><Icon className="size-3.5" style={{ color: stateColor[state] }} />{briefLabel[state]}</span>
                <span className="text-[24px] leading-tight font-bold num" style={{ color: value ? stateColor[state] : undefined }}>{count(value)}</span>
                <span className="text-[11px] text-muted-foreground group-hover:text-foreground">tokens in view →</span>
              </Link>
            );
          })}
        </div>
        <p className="text-[11px] leading-snug text-muted-foreground">Moves between classified states in this window, latest move per token. First classifications out of Unknown are not counted.{data.brief?.sinceVisit ? ' Your last visit is kept only in this browser.' : ''}</p>
        {data.track && data.track.classified > 0 && (
          <Link to="#outcomes" className="mt-auto block rounded-xl border bg-background/45 p-3 transition-colors hover:border-primary/60">
            <p className="flex items-center justify-between text-[12.5px] font-semibold">Did yesterday’s calls hold? <ArrowRight className="size-3.5 text-primary" /></p>
            <p className="mt-1 text-[22px] font-bold num">{count(data.track.held)}<span className="text-[13px] font-medium text-muted-foreground"> of {count(data.track.classified)} states held</span></p>
            <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <span className="bg-primary" style={{ width: `${(data.track.held / data.track.classified) * 100}%` }} />
            </div>
            <p className="mt-1.5 text-[11px] text-muted-foreground">Since {dateTime(data.track.then)} UTC{data.forward?.pending ? ` · forward test: ${count(data.forward.pending.tokens)} states locked, next grade ${dateTime(data.forward.pending.dueAt[0])} UTC` : ''}</p>
          </Link>
        )}
      </div>
    </section>
  );
}

function screenerPath(scope: PulseScope, state?: State, snapshot?: string, changes = false, brief?: { since: string; to: State }) {
  const params = new URLSearchParams();
  if (state) params.set('state', state);
  if (scope !== 'all') params.set('trending', scope === 'watch' ? 'watch' : '1');
  if (snapshot) params.set('snapshot', snapshot);
  if (brief) {
    params.set('movedSince', brief.since);
    params.set('movedTo', brief.to);
  } else if (changes) params.set('changed', '1');
  if (changes) params.set('sort', 'changed');
  else if (scope === 'watch') params.set('sort', 'grade');
  return params.size ? `/screener?${params}` : '/screener';
}

function StateCards({ data, snapshot }: { data: Pulse; snapshot?: string }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
      {data.states.map(({ state, count: value, share, deltaPp }) => {
        const Icon = stateIcon[state];
        const color = stateColor[state];
        return (
          <Link key={state} to={screenerPath(data.scope, state, snapshot)} className="panel group flex min-w-0 flex-col px-3 py-3.5 sm:px-4 transition-colors hover:border-primary/40"
            style={{ borderColor: state === 'Zombie' ? 'color-mix(in srgb, var(--zombie) 35%, transparent)' : undefined }}>
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}><Icon className="size-[18px]" /></span>
              <span className="min-w-0"><span className="block text-[15px] leading-tight font-semibold">{state}</span><span className="block truncate text-[12px] text-muted-foreground" title={data.glossary[state].text}>{data.glossary[state].tag}</span></span>
            </div>
            <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-3">
              <span className="text-[30px] leading-none font-bold num">{value}</span>
              <span className="text-[13px] text-foreground/85 num">{pct(share, 1)}</span>
            </div>
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <div className="h-full rounded-full" style={{ width: `${share * 100}%`, background: color }} />
            </div>
            {deltaPp != null && <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="rounded-md border border-ring/30 bg-ring/10 px-1.5 py-0.5 font-medium text-foreground num">
                <span aria-hidden="true">{deltaPp > 0 ? '↑ ' : deltaPp < 0 ? '↓ ' : ''}</span>{deltaPp === 0 ? '0.0 pp' : pp(deltaPp)}
              </span>
              <span className="text-muted-foreground num">{pct(share - deltaPp / 100, 1)} → {pct(share, 1)}</span>
            </div>}
          </Link>
        );
      })}
    </div>
  );
}

const flowColors: Record<string, string> = { Alive: '#27e38a', Declining: '#e9b53c', Zombie: '#f0566b', Dormant: '#9b7bf0', Reviving: '#36d7a0', Unknown: 'var(--unknown)' };

function CohortFlow({ data }: { data: Pulse }) {
  const { launched, dexPools, states } = data.flow;
  const rowH = 30;
  const rowGap = 8;
  const height = states.length * rowH + Math.max(0, states.length - 1) * rowGap;
  const mid = height / 2;
  let stack = mid - Math.min(34, height) / 2;
  return (
    <Card className="h-full">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle>Token Cohort Flow <InfoTip>Tokens from launchpads observed in the last 7 days, those that migrated from the bonding curve to a DEX pool, and the lifecycle state of the migrated pools now.</InfoTip></CardTitle>
        <CardDescription>From launch to today's lifecycle states (last 7 days)</CardDescription>
      </CardHeader>
      <CardContent className="mt-4 flex flex-1 items-center overflow-x-auto scrollbar-thin">
        <div className="flex w-full min-w-[380px] items-center">
          <div className="grid h-[112px] w-[88px] shrink-0 place-items-center rounded-lg border border-primary/60 bg-primary/10 px-1 text-center">
            <div><p className="text-[12px] text-foreground/85">Launchpad</p><p className="text-[21px] leading-tight font-bold num">{count(launched)}</p><p className="text-[11px] leading-tight text-foreground/75">new tokens<br />(7D)</p></div>
          </div>
          <svg viewBox="0 0 28 20" className="mx-1 h-4 w-6 shrink-0" aria-hidden><path d="M0 7h16V1l12 9-12 9v-6H0z" fill="#27e38a" /></svg>
          <div className="grid h-[112px] w-[98px] shrink-0 place-items-center rounded-lg border border-primary/40 bg-card px-1 text-center">
            <div><p className="text-[12px] text-foreground/85">DEX Pools</p><p className="text-[21px] leading-tight font-bold num">{count(dexPools)}</p><p className="text-[10.5px] leading-tight text-foreground/75">migrated to a DEX<br />({pct(launched ? dexPools / launched : null)} of launches)</p></div>
          </div>
          <svg className="h-auto min-w-[16px] flex-1" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" style={{ height }} aria-hidden>
            {states.map(({ state, share }, index) => {
              const width = Math.max(2, share * 34);
              const y1 = stack;
              stack += width;
              const y2 = index * (rowH + rowGap) + rowH / 2 - width / 2;
              return <path key={state} d={`M0 ${y1} C 55 ${y1}, 45 ${y2}, 100 ${y2} L100 ${y2 + width} C 45 ${y2 + width}, 55 ${y1 + width}, 0 ${y1 + width} Z`} fill={flowColors[state]} opacity={0.4} />;
            })}
          </svg>
          <div className="flex w-[136px] shrink-0 flex-col" style={{ gap: rowGap }}>
            {states.map(({ state, share, count: value }) => (
              <div key={state} className="flex items-center justify-between gap-1 rounded-md border px-2 text-[12px] whitespace-nowrap" style={{ height: rowH,
                borderColor: `color-mix(in srgb, ${flowColors[state]} 50%, transparent)`, background: `color-mix(in srgb, ${flowColors[state]} 14%, transparent)` }}>
                <span className="font-medium">{state}</span><span className="text-foreground/85 num">{pct(share, 0)} ({count(value)})</span>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
      <Findings lines={data.flowNote} className="mx-4 mb-4" />
    </Card>
  );
}

function SurvivalDistribution({ data }: { data: Pulse }) {
  const rows = data.survival.map((bucket) => ({ ...bucket, value: bucket.share == null ? 0 : bucket.share * 100 }));
  const any = rows.some((row) => row.tokens > 0);
  return (
    <Card className="h-full">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle>Survival Distribution <InfoTip>Launch-cohort tokens grouped by pool age. Share = tokens with a trade in the last 24h. Buckets fill as the cohort ages; CoinGecko's Pump.fun study is a separate, bonding-curve reference.</InfoTip></CardTitle>
        <CardDescription>Share of tokens still trading by age (launch cohort observed by Token Pulse)</CardDescription>
      </CardHeader>
      <CardContent className="mt-1 flex-1">
        {!any ? <Empty className="h-[190px]">Collecting the launch cohort. Buckets appear as tokens age.</Empty> : (
          <div>
            <ResponsiveContainer width="100%" height={176}>
              <BarChart data={rows} margin={{ top: 20, right: 0, left: 0, bottom: 0 }} barCategoryGap="18%">
                <CartesianGrid stroke="#173326" vertical={false} />
                <YAxis domain={[0, 100]} ticks={[0, 20, 40, 60, 80, 100]} tickFormatter={(v) => `${v}%`} tick={{ fill: '#93a89d', fontSize: 11 }} axisLine={false} tickLine={false} width={38} />
                <XAxis dataKey="label" hide />
                <Bar dataKey="value" radius={[3, 3, 0, 0]} isAnimationActive={false} minPointSize={2}>
                  {rows.map((row) => <Cell key={row.key} fill={row.share == null ? '#1a3a2b' : '#22c87a'} />)}
                  <LabelList dataKey="share" position="top" formatter={(value: unknown) => (value == null ? 'pending' : pct(value as number))} fill="#eef5f1" fontSize={12} fontWeight={600} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <div className="grid grid-cols-[38px_repeat(4,minmax(0,1fr))] text-center">
              <span />
              {rows.map((row) => <span key={row.key} className="text-[11.5px] leading-tight">{row.label}<span className="block truncate px-0.5 text-[10px] text-muted-foreground">{row.hint}</span></span>)}
              <span className="mt-2 border-t pt-1.5 text-left text-[10.5px] text-muted-foreground">Tokens</span>
              {rows.map((row) => <span key={row.key} className="mt-2 border-t pt-1.5 text-[12px] num">{count(row.tokens)}</span>)}
            </div>
            <Findings lines={data.survivalNote} className="mt-3" />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const sectorIcon: Record<string, typeof Cpu> = { Meme: Smile, AI: Cpu, DeFi: Layers, GameFi: Gamepad2, Social: Users, Infra: Database };

function SegmentBars({ rows, icon }: { rows: SegmentRate[]; icon: (name: string) => typeof Cpu }) {
  if (!rows.length) return <Empty className="h-[180px]">Sectors appear as CoinGecko token categories are read (a few tokens per snapshot).</Empty>;
  const min = methodology.sectorMin.study;
  const max = Math.max(...rows.map((row) => row.aliveRate ?? 0), 0.01);
  return (
    <div className="flex flex-col gap-[9px]">
      <div className="grid grid-cols-[20px_96px_minmax(0,1fr)_52px_44px] gap-2.5 text-[11px] text-muted-foreground">
        <span /><span>Segment</span><span /><span className="text-right">Rate</span><span className="text-right">n</span>
      </div>
      {rows.slice(0, 6).map((row) => {
        const Icon = icon(row.name);
        const thin = row.classified < min;
        return (
          <div key={row.name} className={cn('grid grid-cols-[20px_96px_minmax(0,1fr)_52px_44px] items-center gap-2.5 text-[13.5px]', thin && 'opacity-45')}
            title={thin ? `Fewer than ${min} classified tokens: shown for coverage, not compared.` : `${row.classified} of ${row.tokens} tokens classified`}>
            <Icon className="size-[17px] text-primary" />
            <span className="truncate">{row.name}</span>
            <span className="h-[9px] rounded-sm bg-white/8"><span className="block h-full rounded-sm bg-gradient-to-r from-[#14945a] to-primary" style={{ width: `${((row.aliveRate ?? 0) / max) * 100}%` }} /></span>
            <span className="text-right num">{pct(row.aliveRate)}</span>
            <span className="text-right text-[12px] text-muted-foreground num">{count(row.classified)}</span>
          </div>
        );
      })}
    </div>
  );
}

function Comparison({ data }: { data: Pulse }) {
  const comparable = (rows: SegmentRate[]) => rows.filter((row) => row.classified >= methodology.sectorMin.study).length;
  const [tab, setTab] = useState(() => (comparable(data.sectors) >= 2 || comparable(data.launchpads) < 2 ? 'sector' : 'launchpad'));
  const [metric, setMetric] = useState<'aliveRate' | 'zombieRate'>('aliveRate');
  const rows = (tab === 'sector' ? data.sectors : data.launchpads).map((row) => ({ ...row, aliveRate: row[metric] }))
    .sort((a, b) => Number(b.classified >= methodology.sectorMin.study) - Number(a.classified >= methodology.sectorMin.study) || (b.aliveRate ?? 0) - (a.aliveRate ?? 0));
  const note = tab === 'sector' ? data.segmentNote.sector : data.segmentNote.launchpad;
  const withSector = data.sectors.reduce((sum, row) => sum + row.tokens, 0);
  return (
    <Card className="h-full">
      <CardHeader><CardTitle>Sector / Launchpad Comparison <InfoTip>Active rate = Alive, Declining or Reviving among classified tokens in this view. Zombie rate uses the same base. Segments with fewer than {methodology.sectorMin.study} classified tokens are dimmed and not compared.</InfoTip></CardTitle></CardHeader>
      <CardContent className="mt-3 flex flex-1 flex-col">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Tabs value={tab} onValueChange={setTab}><TabsList><TabsTrigger value="sector" className="px-2.5 text-[13px] data-[state=active]:bg-accent data-[state=active]:text-foreground">By Sector</TabsTrigger><TabsTrigger value="launchpad" className="px-2.5 text-[13px] data-[state=active]:bg-accent data-[state=active]:text-foreground">By Launchpad</TabsTrigger></TabsList></Tabs>
          <Select value={metric} onValueChange={(value) => setMetric(value as typeof metric)}>
            <SelectTrigger className="h-8 border-none bg-transparent px-1.5 text-[12.5px] text-foreground/85"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="aliveRate">Active Rate</SelectItem><SelectItem value="zombieRate">Zombie Rate</SelectItem></SelectContent>
          </Select>
        </div>
        <SegmentBars rows={rows} icon={(name) => (tab === 'sector' ? sectorIcon[name] ?? Layers : Rocket)} />
        <div className="mt-auto space-y-1.5 pt-4">
          {note && <Finding size="sm">{note}</Finding>}
          {tab === 'sector' && <p className="text-[11.5px] leading-snug text-muted-foreground">CoinGecko sector read for {count(withSector)} of {count(data.insight.total)} tokens in this view; more are read each snapshot.</p>}
        </div>
      </CardContent>
    </Card>
  );
}

function Transitions({ data, snapshot }: { data: Pulse; snapshot?: string }) {
  return (
    <Card id="transitions" className="h-full scroll-mt-16">
      <CardHeader className="pb-2">
        <CardTitle>{data.scope === 'watch' ? 'Watchlist State Transitions' : 'Latest State Transitions'} <InfoTip>Every change of state between two snapshots is stored in Postgres. The path of a token, e.g. Alive → Declining → Zombie, is its lifecycle. This list shows moves between classified states; first classifications out of Unknown are left out.</InfoTip></CardTitle>
        <Link to={screenerPath(data.scope, undefined, snapshot, true)} className="text-[12px] font-medium text-primary hover:underline">View all →</Link>
      </CardHeader>
      {data.transitions.length === 0 ? (
        <CardContent><Empty className="h-[210px]">{data.scope === 'watch' ? 'No moves between classified states for these watchlist tokens in the brief window.' : 'No moves between classified states were recorded in the 24 hours leading up to this snapshot.'}</Empty></CardContent>
      ) : (
        <Table>
          <TableHeader><TableRow className="bg-white/[0.02]"><TableHead className="pl-4">Token</TableHead><TableHead>{data.scope === 'watch' ? 'Transition' : 'Transition (24h)'}</TableHead><TableHead className="hidden text-right 2xl:table-cell">Mcap</TableHead><TableHead className="text-right">Vol (24h)</TableHead><TableHead className="pr-4 text-right">Age</TableHead></TableRow></TableHeader>
          <TableBody>
            {data.transitions.map((move) => (
              <TableRow key={move.mint + move.at} className="cursor-pointer">
                <TableCell className="pl-4"><Link to={`/autopsy/${move.mint}`} className="flex items-center gap-2.5"><TokenAvatar image={move.image} mint={move.mint} symbol={move.symbol} size={28} />
                  <span className="leading-tight"><span className="block font-semibold">{move.symbol.toUpperCase()}</span><span className="block max-w-[90px] truncate text-[11.5px] text-muted-foreground">{move.name}</span></span></Link></TableCell>
                <TableCell><span className="inline-flex items-center gap-1.5"><StateBadge state={move.from} /><ArrowRight className="size-3.5" /><StateBadge state={move.to} /></span><InfoTip><Marked text={move.detail} /></InfoTip>
                  <EvidencePath mint={move.mint} className="mt-1" /></TableCell>
                <TableCell className="hidden text-right num 2xl:table-cell">{usd(move.marketCapUsd)}</TableCell>
                <TableCell className="text-right num">{usd(move.volume24h)}</TableCell>
                <TableCell className="pr-4 text-right num">{age(move.poolCreatedAt).split(' ')[0]}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}

function ResearchCard({ data, onShare }: { data: Pulse; onShare: () => void }) {
  const report = data.research;
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle><FileText className="size-5" /> Daily Research</CardTitle>
        {report && <span className="rounded-full border bg-background/60 px-2.5 py-0.5 text-[12px]" title="Report snapshot">{dateTime(report.asOf)} UTC</span>}
      </CardHeader>
      <CardContent className="mt-2 flex flex-1 flex-col">
        {!report ? <Empty className="h-[200px]">The first daily report is written after the first snapshot.</Empty> : (
          <>
            <div className="flex gap-3">
              <h3 className="flex-1 text-[17px] leading-snug font-bold"><Marked text={report.title} /></h3>
              <div className="h-[56px] w-[100px] shrink-0 rounded-md border bg-[radial-gradient(circle_at_70%_40%,rgba(155,123,240,.6),transparent_60%),linear-gradient(135deg,#0d2a1d,#0a1712)]"><SolanaMark className="m-auto mt-4 h-6 w-8" /></div>
            </div>
            <p className="mt-2 text-[13.5px] leading-snug text-foreground/85"><Marked text={report.dek} /></p>
            {report.updateLine && <Finding kind="change" size="sm" label="Since publication" className="mt-3"><Marked text={report.updateLine} /></Finding>}
            <span className="flex-1" />
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild><Link to={`/research/${report.id}`}>Read Full Research <ArrowRight /></Link></Button>
              <Button variant="outline" onClick={onShare}><Share2 /> Share</Button>
              <Button variant="outline" size="icon" aria-label="Export PDF" title="Export PDF" onClick={() => window.print()}><Download /></Button>
              <Button variant="outline" size="icon" aria-label="Save" title="Save" onClick={() => localStorage.setItem('saved-report', report.id)}><Bookmark /></Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Did the flags hold? The states recorded about a day earlier, read again in this snapshot. Text from the API. */
function WatchSnapshot({ watch, snapshot }: { watch: NonNullable<Pulse['watch']>; snapshot?: string }) {
  const total = watch.grades.reduce((sum, group) => sum + group.count, 0);
  return (
    <section aria-labelledby="watch-snapshot" className="panel min-w-0 scroll-mt-20 space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="watch-snapshot" className="flex flex-wrap items-center gap-2 text-base font-semibold"><Sparkles className="size-4 text-primary" /> Tokens to watch <span className="text-xs font-normal text-muted-foreground">{count(total)} of {count(watch.trending)} trending</span></h2>
          <p className="mt-1 text-xs text-muted-foreground">Lifecycle describes the observed state. The watch grade summarizes the evidence for a closer look.</p>
        </div>
        <Button asChild variant="outline" size="sm"><Link to={screenerPath('watch', undefined, snapshot)}>Screen watchlist <ArrowRight /></Link></Button>
      </div>
      <div className="grid gap-2 md:grid-cols-3">
        {watch.grades.map(({ grade, count: amount, example }) => (
          <article key={grade} className="min-w-0 rounded-lg border bg-background/55 p-3">
            <div className="flex items-center justify-between gap-2"><GradeChip grade={grade} /><span className="text-lg font-semibold num">{count(amount)}</span></div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground"><GradeDefinition grade={grade} /></p>
            {example && <div className="mt-2 border-t pt-2">
              <Link to={'/autopsy/' + example.mint} aria-label={'Open live Autopsy for ' + example.symbol.toUpperCase()} className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm font-medium hover:text-primary">
                <GradedAvatar image={example.image} mint={example.mint} symbol={example.symbol} grade={grade} size={26} />
                <span className="min-w-0 break-words">{example.symbol.toUpperCase()} <span className="text-xs text-muted-foreground">{example.name}</span></span>
                <StateBadge state={example.state} />
              </Link>
              {example.lens?.reason && <p className="mt-2 text-xs leading-relaxed"><Marked text={example.lens.reason} /></p>}
            </div>}
          </article>
        ))}
      </div>
      {watch.coverage?.text && <p className="text-xs leading-relaxed text-muted-foreground"><Marked text={watch.coverage.text} /></p>}
      <div id="watch-track" className="scroll-mt-20 border-t pt-3">
      {watch.track ? <>
          <h3 className="text-sm font-semibold">Watch Grade Track Record <span className="text-xs font-normal text-muted-foreground">· from {dateTime(watch.track.asOf)} UTC</span></h3>
          <div className="mt-2 grid gap-2 md:grid-cols-3">
            {watch.track.grades.map(({ grade, total: prior, kept, changed, left, unread }) => (
              <div key={grade} className="rounded-lg border bg-background/55 px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-1.5"><GradeChip grade={grade} />
                  <span>{prior ? <><strong className="num">{count(kept)} of {count(prior)}</strong> kept grade</> : 'No earlier matches'}</span></div>
                {prior > 0 && <div className="mt-1.5 flex flex-wrap gap-x-2 text-muted-foreground">
                  <span>{count(changed)} changed grade</span><span>{count(left)} left watchlist</span><span>{count(unread)} unavailable</span>
                </div>}
              </div>
            ))}
          </div>
      </> : <p className="text-xs text-muted-foreground">An earlier snapshot is needed to compare watch grades.</p>}
      </div>
    </section>
  );
}

const matrixColumns: State[] = ['Alive', 'Declining', 'Zombie', 'Reviving', 'Dormant', 'Unknown'];

/** Earlier state against the state now, from `track.matrix`. Counts only: every sentence comes from the API. */
function TransitionMatrix({ data }: { data: Pulse }) {
  const track = data.track;
  const rows = track?.matrix ?? [];
  return (
    <Card className="h-full">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle><Layers className="size-5 text-primary" /> Lifecycle Track Record <InfoTip>Each row is a state recorded at the earlier snapshot; each column is where those tokens are in this snapshot. The diagonal counts states that held. Tokens that were not read again are counted apart, never as a change. It measures whether a state persists, not whether it was right: blind hand labels in the validation ledger answer that. States are compared as recorded, under the methodology version of the time.</InfoTip></CardTitle>
        <CardDescription>Where did each state of the earlier snapshot go?{track?.then ? ` ${dateTime(track.then)} UTC → ${data.meta.asOf ? `${dateTime(data.meta.asOf)} UTC` : 'now'}.` : ''}</CardDescription>
      </CardHeader>
      <CardContent className="mt-3 flex flex-col gap-3">
        {track && track.classified > 0 && (
          <div className="flex items-baseline gap-2 rounded-lg border bg-background/50 px-3 py-2">
            <span className="text-[26px] font-bold num">{count(track.held)}<span className="text-[14px] font-medium text-muted-foreground"> of {count(track.classified)}</span></span>
            <span className="text-[12.5px] text-muted-foreground">classified tokens kept their state · the diagonal below</span>
          </div>
        )}
        {!rows.length ? <Empty className="h-[160px]">An earlier snapshot in this view is needed.</Empty> : (
          <div className="overflow-x-auto">
            <Table className="text-[12.5px]">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[120px]">Then ↓ · Now →</TableHead>
                  {matrixColumns.map((state) => <TableHead key={state} className="text-right">{state}</TableHead>)}
                  <TableHead className="text-right">Not re-read</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const read = row.n - row.unread;
                  return (
                    <TableRow key={row.state}>
                      <TableCell><StateBadge state={row.state} /> <span className="ml-1 text-muted-foreground num">{count(row.n)}</span></TableCell>
                      {matrixColumns.map((state) => {
                        const value = row.to[state];
                        const weight = read ? value / read : 0;
                        return (
                          <TableCell key={state} className={cn('text-right num', state === row.state && 'font-bold')}
                            style={value ? { background: `color-mix(in oklab, ${stateColor[state]} ${Math.round(8 + weight * 42)}%, transparent)` } : undefined}
                            title={read ? `${count(value)} of ${count(read)} re-read ${row.state} tokens are ${state} now` : undefined}>
                            {value && track?.thenSnapshot
                              ? <Link className="underline-offset-2 hover:underline focus-visible:underline" to={`/screener?then=${track.thenSnapshot}&thenScope=${data.scope}&thenState=${row.state}&state=${state}${data.meta.snapshotId ? `&snapshot=${data.meta.snapshotId}` : ''}`}
                                  aria-label={`Open the ${count(value)} tokens that were ${row.state} and are ${state} now in Token Screener`}>{count(value)}</Link>
                              : value ? count(value) : '·'}
                          </TableCell>
                        );
                      })}
                      <TableCell className="text-right text-muted-foreground num">{row.unread ? count(row.unread) : '·'}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        {track && <Findings lines={track.text} kinds={track.then ? ['finding', 'finding', 'caveat'] : ['caveat']} />}
      </CardContent>
    </Card>
  );
}

/** Forward test: states locked in the repository before their outcome, graded after the horizon. */
function ForwardTest({ data }: { data: Pulse }) {
  const forward = data.forward;
  const graded = forward && forward.tests.length > 0;
  return (
    <Card className="h-full">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle><CheckCircle2 className="size-5 text-primary" /> Forward Test <InfoTip>States of one snapshot are written to the repository with a SHA-256 hash before their outcome exists. After 24h and 48h the same pools are read again from CoinGecko. The hypotheses and the fade rule were written before the first lock, and every result is published whatever it shows. Method and p-values are in the validation ledger.</InfoTip></CardTitle>
        <CardDescription>Do Zombie and Declining calls fade more often than Alive?{graded ? ` Lock ${dateTime(forward.snapshotAsOf)} UTC, graded after ${forward.hours}h.` : ''}</CardDescription>
      </CardHeader>
      <CardContent className="mt-3 flex flex-col gap-3">
        {!forward && <Empty className="h-[160px]">No lock is recorded yet.</Empty>}
        {graded && (
          <div className="grid gap-2 sm:grid-cols-2">
            {forward.tests.map((test) => (
              <div key={test.id} className="rounded-lg border bg-background/50 px-3 py-2">
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="font-semibold">{test.id} · {test.state} vs {test.against}</span>
                  <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', test.supported ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground')}>
                    {test.n ? (test.supported ? 'Supported' : 'Not supported') : 'No sample'}
                  </span>
                </div>
                {[{ label: test.state, k: test.k, n: test.n }, { label: test.against, k: test.baseK, n: test.baseN }].map((bar) => (
                  <div key={bar.label} className="mt-1.5 flex items-center gap-2 text-[12px]">
                    <span className="w-[72px] text-muted-foreground">{bar.label}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full" style={{ width: `${bar.n ? (bar.k / bar.n) * 100 : 0}%`, background: stateColor[bar.label as State] }} />
                    </span>
                    <span className="w-[72px] text-right num">{count(bar.k)} of {count(bar.n)}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
        {forward?.pending && (
          <div className="rounded-lg border bg-background/50 px-3 py-2.5">
            <p className="flex flex-wrap items-baseline justify-between gap-2 text-[12.5px]"><span className="font-semibold">Locked before the outcome</span>
              <span className="text-muted-foreground">{dateTime(forward.pending.snapshotAsOf)} UTC · {count(forward.pending.tokens)} states</span></p>
            <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={forward.pending.states.map((item) => `${item.state} ${item.count}`).join(', ')}>
              {forward.pending.states.map((item) => <span key={item.state} style={{ width: `${(item.count / forward.pending!.tokens) * 100}%`, background: stateColor[item.state] }} />)}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px]">
              {forward.pending.states.map((item) => <span key={item.state} className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: stateColor[item.state] }} />{item.state} <b className="num">{count(item.count)}</b></span>)}
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {forward.pending.due.map((hours, index) => (
                <div key={hours} className="rounded-md border border-dashed px-2 py-1.5 text-[11.5px]">
                  <p className="font-semibold">{hours}h grade</p>
                  <p className="text-muted-foreground">due {dateTime(forward.pending!.dueAt[index])} UTC</p>
                </div>
              ))}
            </div>
          </div>
        )}
        {forward && <Findings lines={forward.text} kinds={forward.text.map((_, index) => (graded && index < forward.tests.length ? 'finding' : 'caveat'))} />}
      </CardContent>
    </Card>
  );
}

function WhyItMatters({ data }: { data: Pulse }) {
  return (
    <section aria-labelledby="why-it-matters" className="panel px-4 py-4">
      <h2 id="why-it-matters" className="flex items-center gap-2 text-[16px] font-semibold"><Sparkles className="size-5 text-primary" /> Why It Matters</h2>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {data.narrative.notes.map(({ label, text }) => (
          <Finding key={label} label={label.replace(/:$/, '')}>{text}</Finding>
        ))}
      </div>
    </section>
  );
}

export function MarketPulse() {
  const [params, setParams] = useSearchParams();
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
  const requestedCompare = params.get('compare') ?? '7';
  const compare = ['1', '7', '30', '90'].includes(requestedCompare) ? requestedCompare : '7';
  const snapshot = params.get('snapshot') || undefined;
  const [share, setShare] = useState(false);
  const requestedScope = params.get('scope');
  const scope: PulseScope = requestedScope === 'all' || requestedScope === 'watch' ? requestedScope : 'trending';
  const [lastVisit] = useState(readLastVisit);
  const { data, error, isFetching, isPending, isPaused, failureCount, isPlaceholderData, refetch } = usePulse(compare, scope, snapshot, snapshot ? undefined : lastVisit);
  const useLatest = Boolean(snapshot && data && !isPlaceholderData && !data.meta.asOf && data.snapshots.length);
  useEffect(() => {
    if (!useLatest) return;
    const next = new URLSearchParams(params);
    next.delete('snapshot');
    navigate({ pathname, search: next.toString(), hash }, { replace: true });
  }, [hash, navigate, params, pathname, useLatest]);
  const loading = !data?.meta.asOf && (isFetching || useLatest || (isPending && !isPaused));
  useEffect(() => {
    if (!snapshot && data?.meta.asOf) writeLastVisit(data.meta.asOf);
  }, [snapshot, data?.meta.asOf]);
  const setOption = (key: string, value: string, fallback: string) => {
    const next = new URLSearchParams(params);
    if (value === fallback) next.delete(key); else next.set(key, value);
    setParams(next);
  };
  const changeScope = (value: string) => {
    if (value && value !== scope) setOption('scope', value, 'trending');
  };
  return (
    <div className={cn('flex flex-col gap-3.5 transition-opacity', isPlaceholderData && 'pointer-events-none opacity-60')} aria-busy={loading || isPlaceholderData}>
      {!data?.meta.asOf && <PageHeader art={{ from: 'CoinGecko snapshot', to: 'Daily brief' }} title="Market Pulse" description="See what changed across the Solana tokens in your selected snapshot." />}
      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Market Pulse view">
        <ToggleGroup className="flex-wrap justify-start" type="single" value={scope} onValueChange={changeScope} aria-label="Snapshot coverage">
          <ToggleGroupItem value="trending">CoinGecko Trending</ToggleGroupItem>
          <ToggleGroupItem value="all">All Observed</ToggleGroupItem>
          <ToggleGroupItem value="watch"><Sparkles className="size-4" /> Snapshot Watchlist</ToggleGroupItem>
        </ToggleGroup>
        <span className="ml-auto" />
        <MarkLegend className="hidden xl:flex" />
        <SnapshotPicker asOf={data?.meta.asOf ?? null} snapshots={data?.snapshots ?? []} snapshot={snapshot} onSelect={(value) => setOption('snapshot', value, 'latest')} />
      </div>
      {data?.meta.asOf && data.insight.total > 0 && <DailyBrief data={data} onShare={() => setShare(true)} snapshot={snapshot} />}
      {loading && <LoadingPanel className="min-h-[320px]" title="Loading Market Pulse…"
        detail={failureCount ? 'Reconnecting to the snapshot API.' : 'Reading the CoinGecko snapshot and recorded lifecycle transitions.'} />}
      {!loading && (error || isPaused) && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-sm">
          <p>{isPaused ? 'Waiting for a connection to the snapshot API.' : data?.meta.asOf
            ? 'Showing the last loaded snapshot. Market Pulse will retry automatically.'
            : 'The snapshot API did not respond. Market Pulse will retry automatically.'}</p>
          <Button size="sm" variant="outline" disabled={isFetching || isPaused} onClick={() => void refetch()}>Retry Market Pulse</Button>
        </div>
      )}
      {!loading && data && !data.meta.asOf && <Empty className="h-[300px]">The first snapshot is being collected from CoinGecko.</Empty>}
      {data?.meta.asOf && (
        <>
          <div className="grid gap-3 min-[1024px]:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
            <Transitions data={data} snapshot={snapshot} />
            <ResearchCard data={data} onShare={() => setShare(true)} />
          </div>
          <section id="outcomes" aria-labelledby="outcomes-title" className="scroll-mt-20">
            <h2 id="outcomes-title" className="mb-0.5 flex items-center gap-2 px-1 text-[15px] font-semibold">Did yesterday’s calls hold?
              <InfoTip>Four checks on the states, each with its own rule in the validation ledger: whether a move survives the next snapshot, whether healthy markets stay quiet, where an earlier snapshot’s states went, and states locked before their outcome.</InfoTip></h2>
            <p className="mb-2 px-1 text-[12.5px] text-muted-foreground">Move held · controls stay quiet · states a day later · locked before the outcome · does Golden hold</p>
            <div className="grid gap-3 min-[1024px]:grid-cols-2">
              <MoveConfirmCard confirm={data.confirm} />
              <ControlsCard controls={data.controls} />
              <TransitionMatrix data={data} />
              <ForwardTest data={data} />
              {data.goldenHold && <GoldenHoldCard hold={data.goldenHold} />}
            </div>
          </section>
          {data.read && <LifecycleReadCard id="the-read" read={data.read} title="The read on this snapshot" question="Which Solana tokens changed state, why, and what it means for a position." />}
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 px-1 pt-1" role="status">
            <div className="min-w-0">
              <h2 id="lifecycle-mix" className="flex scroll-mt-20 flex-wrap items-center gap-x-2 text-[15px] font-semibold">Lifecycle mix
                <InfoTip>{data.scope === 'trending'
                  ? 'Unique Solana tokens from CoinGecko’s 24h trending pools in the snapshot.'
                  : data.scope === 'watch' ? 'Tokens in the snapshot’s CoinGecko trending set that qualify for the watchlist.' : 'Unique Solana tokens from trending and new pools, available launch samples, and refreshed known pools in the snapshot.'} Percentage points (pp) compare the shares of two observations; each snapshot uses its own token count.</InfoTip>
                {data.comparison && <span className="text-xs font-normal text-muted-foreground">vs. {dateTime(data.comparison.asOf)} UTC · {count(data.comparison.tokens)} tokens {data.compareLabel ? `(${data.compareLabel})` : ''}</span>}
              </h2>
              {data.comparison?.summary && <Finding kind="change" size="sm" label="Lifecycle mix shift" className="mt-2 inline-block"><Marked text={data.comparison.summary} /></Finding>}
              {data.comparison?.shorter && <p className="mt-0.5 text-xs text-muted-foreground">The {compare}-day baseline is unavailable. Showing the longest available comparison.</p>}
              {!data.comparison && <p className="mt-1 text-xs text-muted-foreground">An earlier snapshot in this coverage is needed to show changes.</p>}
            </div>
            <Link to={screenerPath(data.scope, undefined, snapshot)} className="text-xs font-medium text-primary hover:underline">Open in Token Screener →</Link>
          </div>
          <StateCards data={data} snapshot={snapshot} />
          <div className="grid gap-3 min-[1024px]:grid-cols-2 min-[1400px]:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)_minmax(0,0.9fr)]">
            <CohortFlow data={data} />
            <SurvivalDistribution data={data} />
            <div className="min-[1024px]:col-span-2 min-[1400px]:col-span-1"><Comparison data={data} /></div>
          </div>
          {data.watch && <WatchSnapshot watch={data.watch} snapshot={snapshot} />}
          {data.narrative.notes.length > 0 && <WhyItMatters data={data} />}
          <Attribution asOf={data.meta.asOf} />
          {data.research && <ShareDialog open={share} onOpenChange={setShare} reportId={data.research.id} />}
        </>
      )}
    </div>
  );
}

