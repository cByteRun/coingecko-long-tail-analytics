import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Bookmark, CalendarDays, CheckCircle2, ChevronDown, Download, ExternalLink, FileText, Info, Share2, Sparkles, Cpu, Smile, Layers, Gamepad2, Users, Database, Rocket } from 'lucide-react';
import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import type { Pulse, SegmentRate } from '@shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Attribution, DeltaPill, Empty, InfoTip, PageHeader, SolanaMark, StateBadge, TokenAvatar, stateColor, stateIcon } from '@/components/common';
import { usePulse } from '@/lib/api';
import { age, count, date, pct, usd } from '@/lib/format';
import { ShareDialog } from './ShareDialog';

const cardText: Record<string, string> = {
  Alive: 'Active & healthy', Declining: 'Losing momentum', Zombie: 'Trading but weak', Dormant: 'Mostly inactive', Reviving: 'Showing renewed activity',
};

export function DateChip({ asOf }: { asOf: string | null }) {
  return (
    <span className="flex h-10 items-center gap-2 rounded-lg border bg-card/70 px-3 text-[13.5px]">
      <CalendarDays className="size-4" /> {asOf ? `${date(asOf)} – ${date(asOf)}` : 'Collecting first snapshot'} <ChevronDown className="size-4 opacity-70" />
    </span>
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

function Insight({ data, onShare }: { data: Pulse; onShare: () => void }) {
  const { zombies, total, share, previousShare } = data.insight;
  return (
    <section className="panel-glow grid gap-6 px-7 py-5 lg:grid-cols-[1fr_auto]">
      <div>
        <p className="flex items-center gap-2 text-[14px] font-semibold text-primary"><Sparkles className="size-4" /> Today's Key Insight</p>
        <h2 className="mt-1.5 text-[30px] leading-tight font-bold tracking-tight">
          <span className="text-primary">{zombies} of {total}</span> trending pools are trading like <span className="text-primary">zombies</span> today.
        </h2>
        <p className="mt-2 max-w-[760px] text-[14.5px] leading-snug text-foreground/85">
          {pct(share, 0)} of today's trending Solana tokens show at least 3 of 5 zombie signals: repeated trades from the same wallets,
          turnover far above liquidity and no new participants
          {previousShare != null && <> (vs {pct(previousShare, 0)} yesterday)</>}. {data.states.find((s) => s.state === 'Alive')?.count ?? 0} trade
          with broad, organic activity. Heuristic, manipulation not proven.
        </p>
      </div>
      <div className="flex items-start gap-8 border-white/10 lg:border-l lg:pl-8">
        <div>
          <p className="flex items-center gap-2 text-[14px] font-semibold"><Info className="size-4" /> Why it matters</p>
          <ul className="mt-2 space-y-1.5 text-[13px] text-foreground/90">
            {['Signals where attention is being misallocated', 'Helps you avoid likely dead ends', 'Finds healthier tokens with real momentum'].map((text) => (
              <li key={text} className="flex items-center gap-2"><CheckCircle2 className="size-4 text-primary" />{text}</li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col items-center gap-2 pt-3">
          <Button asChild size="lg" className="text-[15px]"><Link to="/screener?state=Zombie&trending=1">Inspect {zombies} Tokens <ArrowRight /></Link></Button>
          <button type="button" onClick={onShare} className="flex items-center gap-1 text-[12.5px] underline underline-offset-2 hover:text-primary cursor-pointer">View full analysis <ExternalLink className="size-3.5" /></button>
        </div>
      </div>
    </section>
  );
}

function StateCards({ data }: { data: Pulse }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      {data.states.map(({ state, count: value, share, deltaPp }) => {
        const Icon = stateIcon[state];
        const color = stateColor[state];
        return (
          <Link key={state} to={`/screener?state=${state}&trending=1`} className="panel group px-4 py-3 transition-colors hover:border-primary/40"
            style={{ borderColor: state === 'Zombie' ? 'color-mix(in srgb, var(--zombie) 35%, transparent)' : undefined }}>
            <div className="flex items-start gap-3">
              <span className="grid size-9 place-items-center rounded-full" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}><Icon className="size-[18px]" /></span>
              <span><span className="block text-[15px] font-semibold">{state}</span><span className="block text-[12px] text-muted-foreground">{cardText[state]}</span></span>
            </div>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-[30px] leading-none font-bold num">{value}</span>
              <span className="flex items-center gap-2 text-[13px]"><span className="num">{pct(share, 0)}</span><DeltaPill value={deltaPp} label={deltaPp == null ? 'no history yet' : data.compareLabel ?? undefined} /></span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

const flowColors: Record<string, string> = { Alive: '#27e38a', Declining: '#e9b53c', Zombie: '#f0566b', Dormant: '#9b7bf0', Reviving: '#36d7a0' };

function CohortFlow({ data }: { data: Pulse }) {
  const { launched, dexPools, states } = data.flow;
  const top = 26;
  const rowHeight = 37;
  return (
    <Card className="h-full">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle>Token Cohort Flow <InfoTip>Tokens from launchpads observed in the last 7 days, those that migrated from the bonding curve to a DEX pool, and the lifecycle state of the migrated pools now.</InfoTip></CardTitle>
        <CardDescription>From launch to today's lifecycle states (last 7 days)</CardDescription>
      </CardHeader>
      <CardContent className="relative mt-2 h-[206px]">
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 470 206" preserveAspectRatio="none" aria-hidden>
          {states.map(({ state, share }, index) => {
            const y = top + index * rowHeight;
            const width = Math.max(3, share * 34);
            return <path key={state} d={`M250 ${103 - width / 2} C 290 ${103 - width / 2}, 290 ${y - width / 2}, 318 ${y - width / 2} L318 ${y + width / 2} C 290 ${y + width / 2}, 290 ${103 + width / 2}, 250 ${103 + width / 2} Z`}
              fill={flowColors[state]} opacity={0.45} />;
          })}
          <path d="M118 96 L132 96 L132 90 L146 103 L132 116 L132 110 L118 110 Z" fill="#27e38a" />
        </svg>
        <div className="absolute top-[42px] left-4 grid h-[110px] w-[102px] place-items-center rounded-lg border border-primary/60 bg-primary/10 text-center">
          <div><p className="text-[12.5px]">Launchpad</p><p className="text-[20px] font-bold num">{count(launched)}</p><p className="text-[11.5px] leading-tight">new tokens<br />(7D)</p></div>
        </div>
        <div className="absolute top-[42px] left-[152px] grid h-[110px] w-[116px] place-items-center rounded-lg border border-primary/40 bg-card text-center">
          <div><p className="text-[12.5px]">DEX Pools</p><p className="text-[20px] font-bold num">{count(dexPools)}</p><p className="text-[11px] leading-tight">migrated to a DEX<br />({pct(launched ? dexPools / launched : null)} of launches)</p></div>
        </div>
        <div className="absolute top-[8px] right-4 flex w-[150px] flex-col gap-[7px]">
          {states.map(({ state, share, count: value }) => (
            <div key={state} className="flex h-[30px] items-center justify-between rounded-md border px-2.5 text-[12px]"
              style={{ borderColor: `color-mix(in srgb, ${flowColors[state]} 50%, transparent)`, background: `color-mix(in srgb, ${flowColors[state]} 16%, transparent)` }}>
              <span className="font-medium">{state}</span><span className="num">{pct(share, 0)} ({count(value)})</span>
            </div>
          ))}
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
          <div className="grid grid-cols-[38px_1fr]">
            <div className="flex h-[158px] flex-col justify-between pt-3 text-right text-[11px] text-muted-foreground">{['100%', '80%', '60%', '40%', '20%', '0%'].map((tick) => <span key={tick}>{tick}</span>)}</div>
            <div>
              <ResponsiveContainer width="100%" height={168}>
                <BarChart data={rows} margin={{ top: 18, right: 4, left: 4, bottom: 0 }} barCategoryGap="14%">
                  <YAxis hide domain={[0, 100]} />
                  <XAxis dataKey="label" hide />
                  <Bar dataKey="value" radius={[2, 2, 0, 0]} isAnimationActive={false} minPointSize={2}>
                    {rows.map((row) => <Cell key={row.key} fill={row.share == null ? '#1a3a2b' : '#22c87a'} />)}
                    <LabelList dataKey="share" position="top" formatter={(value: unknown) => (value == null ? 'pending' : pct(value as number))} fill="#eef5f1" fontSize={12.5} fontWeight={600} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div className="grid grid-cols-4 text-center text-[11.5px]">
                {rows.map((row) => <span key={row.key}>{row.label}<br /><span className="text-[10.5px] text-muted-foreground">{row.hint}</span></span>)}
              </div>
            </div>
            <span className="mt-2 text-[10.5px] text-muted-foreground">Tokens</span>
            <div className="mt-2 grid grid-cols-4 text-center text-[12px] num">{rows.map((row) => <span key={row.key}>{count(row.tokens)}</span>)}</div>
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
          <div key={row.name} className="grid grid-cols-[22px_84px_1fr_52px] items-center gap-2 text-[13.5px]">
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
        <div className="mb-4 flex items-center justify-between">
          <Tabs value={tab} onValueChange={setTab}><TabsList><TabsTrigger value="sector" className="data-[state=active]:bg-accent data-[state=active]:text-foreground">By Sector</TabsTrigger><TabsTrigger value="launchpad" className="data-[state=active]:bg-accent data-[state=active]:text-foreground">By Launchpad</TabsTrigger></TabsList></Tabs>
          <Select value={metric} onValueChange={(value) => setMetric(value as typeof metric)}>
            <SelectTrigger className="h-8 border-none bg-transparent text-[13px]"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="aliveRate">Alive Rate</SelectItem><SelectItem value="zombieRate">Zombie Rate</SelectItem></SelectContent>
          </Select>
        </div>
        <SegmentBars rows={rows} icon={(name) => (tab === 'sector' ? sectorIcon[name] ?? Layers : Rocket)} />
      </CardContent>
    </Card>
  );
}

function Transitions({ data }: { data: Pulse }) {
  return (
    <Card id="transitions" className="h-full">
      <CardHeader className="pb-2">
        <CardTitle>Latest State Transitions <InfoTip>Every change of state between two snapshots is stored in Postgres. The path of a token, e.g. Alive → Declining → Zombie, is its lifecycle.</InfoTip></CardTitle>
        <Link to="/screener?sort=changed" className="text-[12.5px] font-medium text-primary hover:underline">View all →</Link>
      </CardHeader>
      {data.transitions.length === 0 ? (
        <CardContent><Empty className="h-[210px]">Transitions appear from the second snapshot on ({data.meta.snapshots} collected so far). The scheduler takes one every 15 minutes.</Empty></CardContent>
      ) : (
        <Table>
          <TableHeader><TableRow className="bg-white/[0.02]"><TableHead className="pl-4">Token</TableHead><TableHead>Transition (24h)</TableHead><TableHead className="text-right">Mcap</TableHead><TableHead className="text-right">Vol (24h)</TableHead><TableHead className="pr-4 text-right">Age</TableHead></TableRow></TableHeader>
          <TableBody>
            {data.transitions.map((move) => (
              <TableRow key={move.mint + move.at} className="cursor-pointer">
                <TableCell className="pl-4"><Link to={`/autopsy/${move.mint}`} className="flex items-center gap-2.5"><TokenAvatar image={move.image} symbol={move.symbol} size={28} />
                  <span className="leading-tight"><span className="block font-semibold">{move.symbol.toUpperCase()}</span><span className="block max-w-[90px] truncate text-[11.5px] text-muted-foreground">{move.name}</span></span></Link></TableCell>
                <TableCell><span className="inline-flex items-center gap-1.5"><StateBadge state={move.from} /><ArrowRight className="size-3.5" /><StateBadge state={move.to} /></span></TableCell>
                <TableCell className="text-right num">{usd(move.marketCapUsd)}</TableCell>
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
            <div className="mt-3 flex flex-wrap gap-2">
              <Button asChild><Link to={`/research/${report.id}`}>Read Full Research <ArrowRight /></Link></Button>
              <Button variant="outline" onClick={onShare}><Share2 /> Share</Button>
              <Button variant="outline" onClick={() => window.print()}><Download /> Export PDF</Button>
              <Button variant="outline" size="icon" aria-label="Save" onClick={() => localStorage.setItem('saved-report', report.id)}><Bookmark /></Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function WhyItMatters({ data }: { data: Pulse }) {
  const best = [...data.sectors].sort((a, b) => (b.aliveRate ?? 0) - (a.aliveRate ?? 0)).slice(0, 2).map((row) => row.name);
  const items: [string, string][] = [
    ['Market quality:', `A high zombie share (${pct(data.insight.share, 0)} today) signals speculative, short-lived flows.`],
    ['Token hunting:', 'Focus on Alive and Reviving tokens to improve the odds of staying power.'],
    ['Capital efficiency:', `Avoid liquidity traps and allocate to segments with higher survival${best.length ? ` (e.g., ${best.join(', ')})` : ''}.`],
  ];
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
  const [compare, setCompare] = useState('7');
  const [share, setShare] = useState(false);
  const { data, error, isLoading } = usePulse(compare);
  return (
    <div className="flex flex-col gap-3.5">
      <PageHeader title="Market Pulse" description="Today's Solana token market at a glance — lifecycle, flows, survival and what it means.">
        <DateChip asOf={data?.meta.asOf ?? null} />
        <ToggleGroup type="single" value={compare} onValueChange={(value) => value && setCompare(value)}>
          {[['1', '1D'], ['7', '7D'], ['30', '30D'], ['90', '90D']].map(([value, label]) => <ToggleGroupItem key={value} value={value}>{label}</ToggleGroupItem>)}
        </ToggleGroup>
        <ChainSelect />
      </PageHeader>
      {error && <Empty>{(error as Error).message}</Empty>}
      {isLoading && <Empty className="h-[300px]">Loading the latest CoinGecko snapshot…</Empty>}
      {data && !data.meta.asOf && <Empty className="h-[300px]">The first snapshot is being collected from CoinGecko. This takes about a minute on the public API.</Empty>}
      {data?.meta.asOf && (
        <>
          <Insight data={data} onShare={() => setShare(true)} />
          <StateCards data={data} />
          <div className="grid gap-3 xl:grid-cols-[1.07fr_0.92fr_0.88fr]">
            <CohortFlow data={data} />
            <SurvivalDistribution data={data} />
            <Comparison data={data} />
          </div>
          <div className="grid gap-3 xl:grid-cols-[1.07fr_1.1fr_0.78fr]">
            <Transitions data={data} />
            <ResearchCard data={data} onShare={() => setShare(true)} />
            <WhyItMatters data={data} />
          </div>
          <Attribution asOf={data.meta.asOf} />
          {data.research && <ShareDialog open={share} onOpenChange={setShare} reportId={data.research.id} />}
        </>
      )}
    </div>
  );
}

