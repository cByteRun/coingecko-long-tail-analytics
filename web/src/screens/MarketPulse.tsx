import { LoadingPanel } from '@/components/loading';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowRight, Bookmark, CalendarDays, CheckCircle2, Download, ExternalLink, FileText, Info, Share2, Sparkles, Cpu, Smile, Layers, Gamepad2, Users, Database, Rocket } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import type { Pulse, PulseScope, SegmentRate, State } from '@shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Attribution, DeltaPill, Emphasis, Empty, InfoTip, PageHeader, SolanaMark, StateBadge, TokenAvatar, stateColor, stateIcon } from '@/components/common';
import { usePulse } from '@/lib/api';
import { age, count, date, dateTime, pct, time, usd } from '@/lib/format';
import { ShareDialog } from './ShareDialog';

const cardText: Record<string, string> = {
  Alive: 'Active', Declining: 'Losing momentum', Zombie: 'Detector threshold reached', Dormant: 'No trades in 24h', Reviving: 'Renewed activity', Unknown: 'Insufficient evidence',
};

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

export function ChainSelect() {
  return (
    <Select value="solana">
      <SelectTrigger className="h-10 w-[130px] bg-card/70"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="solana"><SolanaMark /> Solana</SelectItem>
        <SelectItem value="other" disabled>Other chains — out of scope</SelectItem>
      </SelectContent>
    </Select>
  );
}

function Insight({ data, onShare, snapshot }: { data: Pulse; onShare: () => void; snapshot?: string }) {
  const { zombies } = data.insight;
  const { headline, highlight, body, points } = data.narrative;
  return (
    <section className="panel-glow grid items-center gap-5 px-4 py-5 sm:px-6 2xl:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-[14px] font-semibold text-primary"><Sparkles className="size-4" /> Today's Key Insight</p>
        <h2 className="mt-1.5 text-[30px] leading-[1.15] font-bold tracking-tight"><Emphasis text={headline} highlight={highlight} /></h2>
        <p className="mt-2 max-w-[760px] text-[14.5px] leading-snug text-foreground/85">{body}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4 self-stretch border-t pt-4 2xl:flex-nowrap 2xl:border-t-0 2xl:border-l 2xl:pt-0 2xl:pl-6">
        <div>
          <p className="flex items-center gap-2 text-[14px] font-semibold"><Info className="size-4" /> Why it matters</p>
          <ul className="mt-2 space-y-1.5 text-[13px] text-foreground/90">
            {points.map((text) => (
              <li key={text} className="flex items-center gap-2"><CheckCircle2 className="size-4 shrink-0 text-primary" />{text}</li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col items-center gap-2.5">
          <Button asChild size="lg" className="text-[15px]"><Link to={screenerPath(data.scope, 'Zombie', snapshot)}>Inspect {count(zombies)} Tokens <ArrowRight /></Link></Button>
          {data.research && <button type="button" onClick={onShare} className="flex items-center gap-1 text-[12.5px] underline underline-offset-2 hover:text-primary cursor-pointer">Share the trending brief <ExternalLink className="size-3.5" /></button>}
        </div>
      </div>
    </section>
  );
}

function screenerPath(scope: PulseScope, state?: State, snapshot?: string) {
  const params = new URLSearchParams();
  if (state) params.set('state', state);
  if (scope === 'trending') params.set('trending', '1');
  if (snapshot) params.set('snapshot', snapshot);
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
              <span className="min-w-0"><span className="block text-[15px] leading-tight font-semibold">{state}</span><span className="block truncate text-[12px] text-muted-foreground">{cardText[state]}</span></span>
            </div>
            <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-3">
              <span className="text-[30px] leading-none font-bold num">{value}</span>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]"><span className="text-foreground/85 num">{pct(share, 0)}</span>{deltaPp != null && <DeltaPill value={deltaPp} label={data.compareLabel ?? undefined} />}</span>
            </div>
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
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const sectorIcon: Record<string, typeof Cpu> = { Meme: Smile, AI: Cpu, DeFi: Layers, GameFi: Gamepad2, Social: Users, Infra: Database };

function SegmentBars({ rows, icon }: { rows: SegmentRate[]; icon: (name: string) => typeof Cpu }) {
  if (!rows.length) return <Empty className="h-[180px]">Sectors appear as CoinGecko token categories are read (a few tokens per snapshot).</Empty>;
  const max = Math.max(...rows.map((row) => row.aliveRate ?? 0), 0.01);
  return (
    <div className="flex flex-col gap-[9px]">
      {rows.slice(0, 6).map((row) => {
        const Icon = icon(row.name);
        return (
          <div key={row.name} className="grid grid-cols-[20px_88px_minmax(0,1fr)_52px] items-center gap-2.5 text-[13.5px]">
            <Icon className="size-[17px] text-primary" />
            <span className="truncate" title={`${row.tokens} tokens`}>{row.name}</span>
            <span className="h-[9px] rounded-sm bg-white/8"><span className="block h-full rounded-sm bg-gradient-to-r from-[#14945a] to-primary" style={{ width: `${((row.aliveRate ?? 0) / max) * 100}%` }} /></span>
            <span className="text-right num">{pct(row.aliveRate)}</span>
          </div>
        );
      })}
    </div>
  );
}

function Comparison({ data }: { data: Pulse }) {
  const [tab, setTab] = useState('sector');
  const [metric, setMetric] = useState<'aliveRate' | 'zombieRate'>('aliveRate');
  const rows = (tab === 'sector' ? data.sectors : data.launchpads).map((row) => ({ ...row, aliveRate: row[metric] }))
    .sort((a, b) => (b.aliveRate ?? 0) - (a.aliveRate ?? 0));
  return (
    <Card className="h-full">
      <CardHeader><CardTitle>Sector / Launchpad Comparison</CardTitle></CardHeader>
      <CardContent className="mt-3">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Tabs value={tab} onValueChange={setTab}><TabsList><TabsTrigger value="sector" className="px-2.5 text-[13px] data-[state=active]:bg-accent data-[state=active]:text-foreground">By Sector</TabsTrigger><TabsTrigger value="launchpad" className="px-2.5 text-[13px] data-[state=active]:bg-accent data-[state=active]:text-foreground">By Launchpad</TabsTrigger></TabsList></Tabs>
          <Select value={metric} onValueChange={(value) => setMetric(value as typeof metric)}>
            <SelectTrigger className="h-8 border-none bg-transparent px-1.5 text-[12.5px] text-foreground/85"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="aliveRate">Alive Rate</SelectItem><SelectItem value="zombieRate">Zombie Rate</SelectItem></SelectContent>
          </Select>
        </div>
        <SegmentBars rows={rows} icon={(name) => (tab === 'sector' ? sectorIcon[name] ?? Layers : Rocket)} />
        {rows.length > 0 && rows.length < 4 && (
          <p className="mt-4 border-t pt-3 text-[12px] leading-snug text-muted-foreground">
            {tab === 'sector' ? 'More sectors appear as CoinGecko token categories are read for the cohort (a few tokens per snapshot).' : 'More launchpads appear as new pools are observed.'}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Transitions({ data, snapshot }: { data: Pulse; snapshot?: string }) {
  return (
    <Card id="transitions" className="h-full scroll-mt-16">
      <CardHeader className="pb-2">
        <CardTitle>Latest State Transitions <InfoTip>Every change of state between two snapshots is stored in Postgres. The path of a token, e.g. Alive → Declining → Zombie, is its lifecycle.</InfoTip></CardTitle>
        <Link to={`/screener?sort=changed${snapshot ? `&snapshot=${encodeURIComponent(snapshot)}` : ''}`} className="text-[12.5px] font-medium text-primary hover:underline">View all →</Link>
      </CardHeader>
      {data.transitions.length === 0 ? (
        <CardContent><Empty className="h-[210px]">No transitions were recorded in the 24 hours leading up to this snapshot.</Empty></CardContent>
      ) : (
        <Table>
          <TableHeader><TableRow className="bg-white/[0.02]"><TableHead className="pl-4">Token</TableHead><TableHead>Transition (24h)</TableHead><TableHead className="hidden text-right 2xl:table-cell">Mcap</TableHead><TableHead className="text-right">Vol (24h)</TableHead><TableHead className="pr-4 text-right">Age</TableHead></TableRow></TableHeader>
          <TableBody>
            {data.transitions.map((move) => (
              <TableRow key={move.mint + move.at} className="cursor-pointer">
                <TableCell className="pl-4"><Link to={`/autopsy/${move.mint}`} className="flex items-center gap-2.5"><TokenAvatar image={move.image} mint={move.mint} symbol={move.symbol} size={28} />
                  <span className="leading-tight"><span className="block font-semibold">{move.symbol.toUpperCase()}</span><span className="block max-w-[90px] truncate text-[11.5px] text-muted-foreground">{move.name}</span></span></Link></TableCell>
                <TableCell><span className="inline-flex items-center gap-1.5"><StateBadge state={move.from} /><ArrowRight className="size-3.5" /><StateBadge state={move.to} /></span><InfoTip>{move.detail}</InfoTip></TableCell>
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
        {report && <span className="rounded-full border bg-background/60 px-2.5 py-0.5 text-[12px]">{date(report.asOf)}</span>}
      </CardHeader>
      <CardContent className="mt-2 flex flex-1 flex-col">
        {!report ? <Empty className="h-[200px]">The first daily report is written after the first snapshot.</Empty> : (
          <>
            <div className="flex gap-3">
              <h3 className="flex-1 text-[17px] leading-snug font-bold">{report.title}</h3>
              <div className="h-[56px] w-[100px] shrink-0 rounded-md border bg-[radial-gradient(circle_at_70%_40%,rgba(155,123,240,.6),transparent_60%),linear-gradient(135deg,#0d2a1d,#0a1712)]"><SolanaMark className="m-auto mt-4 h-6 w-8" /></div>
            </div>
            <p className="mt-2 flex-1 text-[13.5px] leading-snug text-foreground/85">{report.dek}</p>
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

function WhyItMatters({ data }: { data: Pulse }) {
  const items = data.narrative.notes.map(({ label, text }) => [label, text] as const);
  return (
    <Card className="h-full">
      <CardHeader><CardTitle className="text-[18px]"><Sparkles className="size-5 text-primary" /> Why It Matters</CardTitle></CardHeader>
      <CardContent className="mt-2 flex flex-col divide-y divide-border/70">
        {items.map(([title, text]) => (
          <div key={title} className="flex gap-3 py-3">
            <CheckCircle2 className="mt-0.5 size-6 shrink-0 fill-primary/20 text-primary" />
            <p className="text-[13.5px] leading-snug"><b>{title}</b> {text}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function MarketPulse() {
  const [params, setParams] = useSearchParams();
  const requestedCompare = params.get('compare') ?? '7';
  const compare = ['1', '7', '30', '90'].includes(requestedCompare) ? requestedCompare : '7';
  const snapshot = params.get('snapshot') || undefined;
  const [share, setShare] = useState(false);
  const scope: PulseScope = params.get('scope') === 'all' ? 'all' : 'trending';
  const { data, error, isLoading } = usePulse(compare, scope, snapshot);
  const setOption = (key: string, value: string, fallback: string) => {
    const next = new URLSearchParams(params);
    if (value === fallback) next.delete(key); else next.set(key, value);
    setParams(next);
  };
  const changeScope = (value: string) => {
    if (!value || value === scope) return;
    const next = new URLSearchParams(params);
    if (value === 'all') next.set('scope', 'all');
    else next.delete('scope');
    setParams(next);
  };
  return (
    <div className="flex flex-col gap-3.5">
      <PageHeader title="Market Pulse" description="See what changed across the Solana tokens in your selected snapshot." jump={data?.meta.asOf ? { to: '#transitions', label: 'See recent state changes' } : undefined}>
        <SnapshotPicker asOf={data?.meta.asOf ?? null} snapshots={data?.snapshots ?? []} snapshot={snapshot} onSelect={(value) => setOption('snapshot', value, 'latest')} />
        <ToggleGroup aria-label="Compare snapshot history" type="single" value={compare} onValueChange={(value) => value && setOption('compare', value, '7')}>
          {[['1', '1D'], ['7', '7D'], ['30', '30D'], ['90', '90D']].map(([value, label]) => <ToggleGroupItem key={value} value={value}>{label}</ToggleGroupItem>)}
        </ToggleGroup>
        <ChainSelect />
      </PageHeader>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ToggleGroup type="single" value={scope} onValueChange={changeScope} aria-label="Snapshot coverage">
          <ToggleGroupItem value="trending">CoinGecko Trending</ToggleGroupItem>
          <ToggleGroupItem value="all">All Observed</ToggleGroupItem>
        </ToggleGroup>
        <p className="text-xs text-muted-foreground">Launch cohorts and recent transitions use full snapshot coverage.</p>
      </div>
      {error && <Empty>{(error as Error).message}</Empty>}
      {isLoading && <LoadingPanel title="Loading Market Pulse…" detail="Reading the latest CoinGecko snapshot and recorded lifecycle transitions." />}
      {data && !data.meta.asOf && <Empty className="h-[300px]">{snapshot ? 'This snapshot is unavailable. Choose another date or Latest snapshot.' : 'The first snapshot is being collected from CoinGecko.'}</Empty>}
      {data?.meta.asOf && (
        <>
          {data.insight.total > 0 && <Insight data={data} onShare={() => setShare(true)} snapshot={snapshot} />}
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1">
            <div>
              <h2 className="text-sm font-semibold">{data.scope === 'trending' ? `${count(data.insight.total)} CoinGecko trending tokens` : `All ${count(data.insight.total)} observed tokens`}</h2>
              <p className="mt-1 text-xs text-muted-foreground">{data.scope === 'trending'
                ? 'Unique Solana tokens from CoinGecko’s 24h trending pools in the latest snapshot.'
                : 'Unique Solana tokens from trending and new pools, available launch samples, and refreshed known pools in the latest snapshot.'}</p>
            </div>
            <Link to={screenerPath(data.scope, undefined, snapshot)} className="text-xs font-medium text-primary hover:underline">Open in Token Screener →</Link>
          </div>
          <p role="status" className="px-1 text-xs text-muted-foreground">{data.compareLabel ? `Lifecycle comparison ${data.compareLabel}` : `No retained comparison snapshot at least ${compare} days earlier for this selection.`}</p>
          <StateCards data={data} snapshot={snapshot} />
          <div className="grid gap-3 min-[1024px]:grid-cols-2 min-[1400px]:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)_minmax(0,0.9fr)]">
            <CohortFlow data={data} />
            <SurvivalDistribution data={data} />
            <div className="min-[1024px]:col-span-2 min-[1400px]:col-span-1"><Comparison data={data} /></div>
          </div>
          <div className="grid gap-3 min-[1024px]:grid-cols-2 min-[1400px]:grid-cols-[minmax(0,1.05fr)_minmax(0,1.05fr)_minmax(0,0.8fr)]">
            <Transitions data={data} snapshot={snapshot} />
            <ResearchCard data={data} onShare={() => setShare(true)} />
            <div className="min-[1024px]:col-span-2 min-[1400px]:col-span-1"><WhyItMatters data={data} /></div>
          </div>
          <Attribution asOf={data.meta.asOf} />
          {data.research && <ShareDialog open={share} onOpenChange={setShare} reportId={data.research.id} />}
        </>
      )}
    </div>
  );
}

