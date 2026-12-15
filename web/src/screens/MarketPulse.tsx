import { findingPath } from '@/components/path';
import { SegmentGlyph } from '@/components/launchpad';
import { outcome } from '@/components/feed';
import { GoldenHoldCard } from '@/components/golden';
import { outcomeLabel } from '@/components/verdict';
import { LoadingPanel } from '@/components/loading';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { ArrowRight, CalendarDays, CheckCircle2, Download, FileText, Share2, Sparkles, Layers, Search, Activity, Sprout, HelpCircle } from 'lucide-react';
import type { Pulse, PulseScope, SegmentKind, SegmentMetric, SegmentMoves, State } from '@shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { screenQuestion, MoreSection, Attribution, Emphasis, MarkLegend, Empty, Finding, Findings, InfoTip, InsightArt, PageHeader, SolanaMark, StateBadge, TokenAvatar, stateColor, stateIcon, Marked } from '@/components/common';
import { methodology } from '@shared/methodology';
import { useLiquidity, usePulse } from '@/lib/api';
import { FlowBadge, LiquidityMapPanel, useFlowMap } from '@/components/liquidity';
import { readLastVisit, writeLastVisit } from '@/lib/saved';
import { cn } from '@/lib/utils';
import { LifecycleReadCard } from '@/components/read';
import { count, date, dateTime, pct, pp, researchPng, time } from '@/lib/format';
import { GradeChip, GradeDefinition, GradedAvatar } from '@/components/watch';
import { MarketFindingShare, SaveResearchDraft, ShareDialog, TokenFindingShare } from './ShareDialog';
import { plain } from '@shared/marks';
import { ControlsCard, MoveConfirmCard } from '@/components/checks';
import { MemoryStrip } from '@/components/memory';
import { HotPanel } from '@/components/hot';
import { DayLaterPanel, RegimeBar, RegimeText } from '@/components/reads';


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
  Zombie: 'Reached Zombie', Reviving: 'Turned Reviving', Declining: 'Turned Declining', Dormant: 'Went Dormant', Alive: 'Turned Alive', Golden: 'Turned Golden',
};

/** Market Pulse hero: today's finding, the lifecycle moves of the last 24h and the next step. Every sentence comes from the API. */
function DailyBrief({ data, onShare, snapshot }: { data: Pulse; onShare: () => void; snapshot?: string }) {
  const trackHours = data.track?.then && data.meta.asOf
    ? Math.round((Date.parse(data.meta.asOf) - Date.parse(data.track.then)) / 3600000)
    : null;
  const sourceSnapshot = data.snapshots.find((entry) => entry.asOf === data.meta.asOf)?.id;
  const { share, previousShare } = data.insight;
  const watchScope = data.scope === 'watch';
  const order: State[] = watchScope ? ['Golden', 'Alive', 'Reviving'] : ['Zombie', 'Golden', 'Reviving', 'Declining', 'Dormant', 'Alive'];
  const moves = order.map((state) => data.brief?.into.find((item) => item.state === state) ?? { state, count: 0 });
  // The newest move a later snapshot has read again, so the finding and its outcome sit together; else the newest move.
  const latest = data.latestMove ?? null;
  const move = latest?.move ?? data.featuredTransition;
  return (
    <section aria-labelledby="daily-brief" className="brief-hero signal-enter grid gap-6 p-4 sm:p-6 min-[1300px]:grid-cols-[minmax(0,1fr)_minmax(380px,470px)]">
      <InsightArt from="CoinGecko snapshot" to="Daily brief" className="insight-art-hero" />
      <div className="relative flex min-w-0 flex-col">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] font-medium">
          <span className="live-dot" aria-hidden="true" />
          <span className="text-muted-foreground">{date(data.meta.asOf!)} · {time(data.meta.asOf!)} UTC · CoinGecko {watchScope ? 'snapshot watchlist' : data.scope === 'trending' ? 'trending' : 'observed'} tokens</span>
          {data.research && <Button className="ml-auto" variant="outline" size="sm" onClick={onShare}><Share2 /> Share Daily Research</Button>}
        </p>
        <p className="mt-2 inline-flex w-fit max-w-full items-center gap-1.5 rounded-full border border-primary/35 bg-primary/[0.07] px-2.5 py-0.5 text-[12.5px] text-foreground/90"><HelpCircle className="size-3.5 shrink-0 text-primary" /><span className="text-muted-foreground">This screen answers:</span> {screenQuestion.pulse}</p>
        {watchScope ? <h1 id="daily-brief" className="brief-title mt-3">Snapshot Watchlist</h1> : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <h1 id="daily-brief" className="text-[34px] leading-none font-bold num">{count(data.brief?.moved ?? 0)} <span className="text-[18px] font-semibold text-muted-foreground">of {count(data.insight.total)}</span></h1>
              <p className="mt-1 text-[13px] text-foreground/85">changed state {data.brief?.sinceVisit ? 'since your last visit' : 'in the last 24h'}</p>
            </div>
            {data.track && data.track.classified > 0 && (
              <Link to="#outcomes" className="group rounded-lg hover:bg-primary/5">
                <p className="text-[34px] leading-none font-bold num text-primary">{count(data.track.held)} <span className="text-[18px] font-semibold text-muted-foreground">of {count(data.track.classified)}</span></p>
                <p className="mt-1 text-[13px] text-foreground/85">classified tokens kept their state{trackHours != null ? ` after ${trackHours}h` : ''} <ArrowRight className="inline size-3.5 text-primary" /></p>
                <span className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><span className="bg-primary" style={{ width: `${(data.track.held / data.track.classified) * 100}%` }} /></span>
              </Link>
            )}
          </div>
        )}
        {move && <section aria-label="Inspected transition" className="mt-4 rounded-xl border border-primary/30 bg-background/65 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <h2 className="font-semibold text-primary">{latest ? 'A move and what became of it' : 'Latest transition in this view'}</h2>
            <div className="flex flex-wrap items-center gap-2">
              <time dateTime={move.at} className="text-muted-foreground">{dateTime(move.at)} UTC</time>
              <TokenFindingShare label="Share move" mint={move.mint} symbol={move.symbol} snapshotId={sourceSnapshot} move={move.at} />
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <TokenAvatar image={move.image} mint={move.mint} symbol={move.symbol} size={32} />
              <span className="min-w-0 break-words"><strong className="block text-sm">{move.symbol.toUpperCase()}</strong><span className="block text-xs text-muted-foreground">{move.name}</span></span>
            </div>
            <div className="inline-flex flex-wrap items-center gap-1.5">
              <StateBadge state={move.from} icon /><ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true" /><StateBadge state={move.to} icon />
            </div>
          </div>
          <div className={cn('mt-2.5 grid gap-2', latest && 'sm:grid-cols-2')}>
            {move.reason && <div className="text-[12.5px] leading-relaxed text-foreground/85"><p className="text-[10.5px] font-semibold tracking-[.08em] text-muted-foreground uppercase">Why the rule fired</p><Marked text={move.reason} /></div>}
            {latest && <div className="text-[12.5px] leading-relaxed text-foreground/85"><p className="text-[10.5px] font-semibold tracking-[.08em] text-muted-foreground uppercase">What the next snapshot showed</p>
              <p className="text-[15px] font-semibold">{outcomeLabel[latest.durability.move?.check ?? 'pending']}</p>
              {latest.durability.outcome[0] && <p className="mt-0.5 text-[12px] text-foreground/80"><Marked text={latest.durability.outcome[0]} /></p>}</div>}
          </div>
          <div className="mt-3 border-t pt-3">
            <Button asChild size="sm"><Link to={findingPath(move.mint, data.meta.snapshotId, move.at, '#move-verdict')}><Search /> Inspect transition</Link></Button>
          </div>
        </section>}

      </div>
      <div className="relative flex min-w-0 flex-col gap-3 rounded-xl border bg-background/55 p-4 backdrop-blur-sm">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[14px] font-semibold">{data.brief?.sinceVisit ? 'Since your last visit' : 'Lifecycle moves · last 24h'}
            {data.brief && <span className="block text-[11.5px] font-normal text-muted-foreground">from {dateTime(data.brief.since)} UTC</span>}</h2>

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


const stateOrder: State[] = ['Zombie', 'Golden', 'Declining', 'Dormant', 'Reviving', 'Alive'];
const metricLabel = { moved: 'Moved', held: 'Held when read again', zombie: 'Into Zombie' } as const;

/**
 * Lifecycle moves by sector and launchpad: which segment moved, into which state, and whether its moves held at the
 * next snapshot. The finding on top comes from the API for the chosen segment kind and metric; the rows show the two
 * counts behind it apart (tokens that moved of the segment's tokens, moves that held of those read again), so a large
 * segment does not look unstable by size alone. The snapshot's state mix stays in Lifecycle mix.
 */
function SegmentMovesCard({ data }: { data: Pulse }) {
  const { segments } = data;
  const comparableCount = (rows: SegmentMoves[]) => rows.filter((row) => row.comparable).length;
  const [tab, setTab] = useState<SegmentKind>(() => (comparableCount(segments.sector) >= 2 || comparableCount(segments.launchpad) < 2 ? 'sector' : 'launchpad'));
  const [metric, setMetric] = useState<SegmentMetric>('moved');
  const readOf = (row: SegmentMoves) => row.outcomes.held + row.outcomes.reverted + row.outcomes.onward;
  const value = (row: SegmentMoves) => metric === 'moved' ? row.moved / row.tokens
    : metric === 'zombie' ? (row.into.Zombie ?? 0) / row.tokens
      : readOf(row) ? row.outcomes.held / readOf(row) : -1;
  const eligible = (row: SegmentMoves) => (metric === 'held' ? row.readable : row.comparable);
  const rows = [...segments[tab]].sort((a, b) => Number(eligible(b)) - Number(eligible(a)) || value(b) - value(a)).slice(0, 8);
  const finding = segments.text[tab][metric];
  const snapshotId = data.meta.snapshotId;
  const open = (name: string) => {
    const params = new URLSearchParams({ [tab]: name, sort: 'changed' });
    if (data.scope !== 'all') params.set('trending', data.scope === 'watch' ? 'watch' : '1');
    if (snapshotId != null) params.set('snapshot', String(snapshotId));
    if (segments.since) params.set('movedSince', segments.since);
    return `/screener?${params}`;
  };
  return (
    <Card id="segment-moves" className="h-full scroll-mt-16">
      <CardHeader className="flex-col items-start gap-0.5">
        <CardTitle>Lifecycle moves by sector and launchpad <InfoTip>Moved: tokens of the segment with a move between classified states in the window (latest move per token), split by the state reached. Held when read again: every move of the segment in the window at its first later snapshot. Segments with fewer than {methodology.segments.minTokens} tokens, or fewer than {methodology.segments.minRead} moves read again for Held, are shown for coverage, not compared. Launchpad from the mint suffix or the bonding-curve DEX; sector from CoinGecko token categories.</InfoTip></CardTitle>
        <p className="text-[12.5px] text-muted-foreground">Which segment moved, and did its moves hold?{segments.since ? ` Since ${dateTime(segments.since)} UTC.` : ''}</p>
      </CardHeader>
      <CardContent className="mt-3 flex flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs value={tab} onValueChange={(next) => setTab(next as SegmentKind)}><TabsList>
            <TabsTrigger value="sector" className="px-2.5 text-[13px] data-[state=active]:bg-accent data-[state=active]:text-foreground">By sector</TabsTrigger>
            <TabsTrigger value="launchpad" className="px-2.5 text-[13px] data-[state=active]:bg-accent data-[state=active]:text-foreground">By launchpad</TabsTrigger>
          </TabsList></Tabs>
          <div role="group" aria-label="Metric" className="flex gap-1 rounded-lg border p-0.5 text-[12px]">
            {(Object.keys(metricLabel) as SegmentMetric[]).map((key) => (
              <button key={key} type="button" aria-pressed={metric === key} onClick={() => setMetric(key)}
                className={cn('rounded-md px-2 py-0.5', metric === key ? 'bg-primary/15 font-semibold text-primary' : 'text-muted-foreground hover:text-foreground')}>{metricLabel[key]}</button>
            ))}
          </div>
        </div>
        {finding && <Finding kind={metric === 'held' ? 'change' : 'finding'}><Marked text={finding} /></Finding>}
        {rows.length === 0 ? <Empty className="h-[160px]">{tab === 'sector' ? 'Sectors appear as CoinGecko token categories are read (a few tokens per snapshot).' : 'No launchpad in this view yet.'}</Empty> : (
          <div className="grid gap-1.5">
            <div className="grid grid-cols-[minmax(0,11rem)_minmax(0,1.3fr)_minmax(0,1fr)] gap-3 px-2 text-[11px] text-muted-foreground">
              <span>{tab === 'sector' ? 'Sector' : 'Launchpad'} · tokens</span><span>Moved, by state reached</span><span>Moves held when read again</span>
            </div>
            {rows.map((row) => {
              const read = readOf(row);
              return (
                <Link key={row.name} to={open(row.name)} title={eligible(row) ? `Open the ${row.name} tokens that moved in Token Screener` : 'Too few to compare: shown for coverage'}
                  className={cn('grid grid-cols-[minmax(0,11rem)_minmax(0,1.3fr)_minmax(0,1fr)] items-center gap-3 rounded-lg border bg-background/40 px-2 py-1.5 text-[12.5px] hover:border-primary/50', !eligible(row) && 'opacity-50')}>
                  <span className="flex min-w-0 items-center gap-2">
                    <SegmentGlyph kind={tab} name={row.name} />
                    <span className="min-w-0 truncate font-medium">{row.name}</span>
                    <span className="ml-auto text-[11px] text-muted-foreground num">{count(row.tokens)}</span>
                  </span>
                  <span className="grid gap-0.5">
                    <span className="flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${row.moved} of ${row.tokens} moved`}>
                      {stateOrder.map((state) => (row.into[state] ?? 0) > 0 && <span key={state} title={`Into ${state}: ${row.into[state]}`} style={{ width: `${((row.into[state] ?? 0) / row.tokens) * 100}%`, background: stateColor[state] }} />)}
                    </span>
                    <span className="text-[11px] text-muted-foreground num"><b className="text-foreground">{count(row.moved)}</b> of {count(row.tokens)} moved{(row.into.Zombie ?? 0) > 0 ? ` · ${row.into.Zombie} into Zombie` : ''}</span>
                  </span>
                  <span className="grid gap-0.5">
                    <span className="flex h-2.5 overflow-hidden rounded-full bg-muted">
                      {read > 0 && (['held', 'reverted', 'onward'] as const).map((key) => row.outcomes[key] > 0 && <span key={key} title={`${outcome[key].label}: ${row.outcomes[key]}`} style={{ width: `${(row.outcomes[key] / read) * 100}%`, background: outcome[key].color }} />)}
                    </span>
                    <span className="text-[11px] text-muted-foreground num">{read ? <><b className="text-foreground">{count(row.outcomes.held)}</b> of {count(read)} held{row.outcomes.reverted ? ` · ${row.outcomes.reverted} went back` : ''}</> : 'not read again yet'}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11.5px] text-muted-foreground">
          <span className="flex flex-wrap items-center gap-x-2.5">{stateOrder.map((state) => <span key={state} className="flex items-center gap-1"><span className="size-2 rounded-full" style={{ background: stateColor[state] }} />{state}</span>)}</span>
          <span className="flex items-center gap-x-2.5">{(['held', 'reverted', 'onward'] as const).map((key) => <span key={key} className="flex items-center gap-1"><span className="size-2 rounded-full" style={{ background: outcome[key].color }} />{outcome[key].label}</span>)}</span>
          {tab === 'launchpad' && <Link to="/survival#launchpads" className="ml-auto font-semibold text-primary hover:underline">Launchpads by launch age in Survival Study →</Link>}
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Where to go next from the market read. Market Pulse answers what changed on the market; each card names the question
 * of another screen and shows its first answer from the API, so the reader picks a screen by its question.
 */
function NextScreens({ data, onShare }: { data: Pulse; onShare: () => void }) {
  const recent = data.transitions.slice(0, 3);
  return (
    <section aria-label="Next screens" className="grid gap-3 min-[1024px]:grid-cols-3">
      <Card id="transitions" className="h-full scroll-mt-16">
        <CardHeader className="flex-col items-start gap-0.5">
          <CardTitle><Activity className="size-5 text-primary" /> Lifecycle Feed</CardTitle>
          <p className="text-[12.5px] text-muted-foreground">What is new for me since my last read, and did earlier moves hold?</p>
        </CardHeader>
        <CardContent className="mt-2 flex flex-1 flex-col gap-2">
          <p className="text-[13px]"><b className="text-[20px] num">{count(data.brief?.moved ?? data.transitions.length)}</b> <span className="text-muted-foreground">moves in this view, each with its reason and outcome</span></p>
          <ul className="grid gap-1">
            {recent.map((move) => (
              <li key={move.mint + move.at}>
                <Link to={findingPath(move.mint, data.meta.snapshotId, move.at, '#move-verdict')} className="flex items-center gap-2 rounded-md border bg-background/45 px-2 py-1 text-[12px] hover:border-primary/50">
                  <TokenAvatar image={move.image} mint={move.mint} symbol={move.symbol} size={18} />
                  <span className="w-20 truncate font-semibold">{move.symbol.toUpperCase()}</span>
                  <StateBadge state={move.from} /><ArrowRight className="size-3 text-muted-foreground" /><StateBadge state={move.to} />
                  <span className="ml-auto text-[11px] text-muted-foreground num">{time(move.at)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <span className="flex-1" />
          <Button asChild variant="outline" className="w-fit"><Link to="/feed">Open Lifecycle Feed <ArrowRight /></Link></Button>
        </CardContent>
      </Card>
      <ResearchCard data={data} onShare={onShare} />
      <Card className="h-full">
        <CardHeader className="flex-col items-start gap-0.5">
          <CardTitle><Sprout className="size-5 text-primary" /> Survival Study</CardTitle>
          <p className="text-[12.5px] text-muted-foreground">Which launches still trade at a given age, by launchpad and sector?</p>
        </CardHeader>
        <CardContent className="mt-2 flex flex-1 flex-col gap-2">
          {data.survivalNote[0] && <p className="text-[13px] leading-snug text-foreground/85"><Marked text={data.survivalNote[0]} /></p>}
          {data.flowNote[0] && <p className="text-[12px] leading-snug text-muted-foreground"><Marked text={data.flowNote[0]} /></p>}
          <span className="flex-1" />
          <Button asChild variant="outline" className="w-fit"><Link to="/survival">Open Survival Study <ArrowRight /></Link></Button>
        </CardContent>
      </Card>
    </section>
  );
}

function ResearchCard({ data, onShare }: { data: Pulse; onShare: () => void }) {
  const report = data.research;
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle><FileText className="size-5" /> Daily Research</CardTitle>
        {report && <span className="rounded-full border bg-background/60 px-2.5 py-0.5 text-[12px]" title="The published edition is fixed at its snapshot; Daily Research opens with the read of the newest one">Published {dateTime(report.asOf)} UTC</span>}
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
              <Button variant="outline" size="icon" asChild><a href={researchPng(report.id)} download={`token-pulse-${report.id}.png`} aria-label="Download research PNG" title="Download research PNG"><Download /></a></Button>
              <SaveResearchDraft reportId={report.id} title={plain(report.title)} />
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Did the flags hold? The states recorded about a day earlier, read again in this snapshot. Text from the API. */
function WatchSnapshot({ watch, snapshot }: { watch: NonNullable<Pulse['watch']>; snapshot?: string }) {
  const flows = useFlowMap();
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
                {!snapshot && flows.get(example.mint) && flows.get(example.mint)!.level !== 'Unknown' && <FlowBadge flow={flows.get(example.mint)!} />}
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

const matrixColumns: State[] = ['Golden', 'Alive', 'Declining', 'Zombie', 'Reviving', 'Dormant', 'Unknown'];

/** Earlier state against the state now, from `track.matrix`. Counts only: every sentence comes from the API. */
function TransitionMatrix({ data }: { data: Pulse }) {
  const track = data.track;
  const rows = track?.matrix ?? [];
  return (
    <Card id="transition-matrix" className="h-full scroll-mt-16">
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
  const [selected, setSelected] = useState('');
  const keyOf = (grade: { lock: string; horizon: number }) => `${grade.lock}|${grade.horizon}`;
  const choices = forward?.results ?? [];
  const grade = choices.find((result) => keyOf(result) === selected) ?? choices.find((result) => result.lock === forward?.lock && result.horizon === forward?.horizon);
  const locked = grade?.rows.reduce((sum, row) => sum + row.locked, 0) ?? 0;
  const read = grade?.rows.reduce((sum, row) => sum + row.read, 0) ?? 0;
  const evidenceRoot = 'https://github.com/cByteRun/coingecko-long-tail-analytics/blob/main';
  return (
    <Card className="h-full">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle><CheckCircle2 className="size-5 text-primary" /> Forward Test <InfoTip>States of one snapshot are written to the repository with a SHA-256 hash before their outcome exists. After 24h and 48h the same pools are read again from CoinGecko. The hypotheses and the fade rule were written before the first lock, and every result is published whatever it shows. Method and p-values are in the validation ledger.</InfoTip></CardTitle>
        <CardDescription>Did the locked readings separate later pool outcomes?</CardDescription>
      </CardHeader>
      <CardContent className="mt-3 flex flex-col gap-3">
        {!forward && <Empty className="h-[160px]">Forward grades are available on the latest market snapshot.</Empty>}
        {grade && (
          <div className="rounded-lg border bg-background/50 p-3">
            <label className="block text-xs font-semibold" htmlFor="forward-grade">Graded horizon</label>
            <select id="forward-grade" className="mt-1 w-full rounded-md border bg-background px-2 py-1.5 text-sm"
              value={keyOf(grade)} onChange={(event) => setSelected(event.target.value)}>
              {choices.map((result) => <option key={keyOf(result)} value={keyOf(result)}>{dateTime(result.snapshotAsOf)} UTC · {result.horizon}h · {result.rules}</option>)}
            </select>
            <p className="mt-2 text-xs text-muted-foreground">
              {count(read)} of {count(locked)} re-read · {grade.hours}h elapsed · methodology {grade.methodology}
            </p>
            <div className="mt-2 flex flex-wrap gap-x-3 text-xs text-primary">
              <a className="hover:underline" href={`${evidenceRoot}/validation/forward/locks/${grade.lock}.json`}>Locked snapshot</a>
              <a className="hover:underline" href={`${evidenceRoot}/docs/VALIDATION.md#locks-and-grades`}>Validation ledger</a>
            </div>
          </div>
        )}
        {grade && (
          <div className="grid gap-2 sm:grid-cols-2">
            {grade.tests.map((test) => (
              <div key={test.id} className="rounded-lg border bg-background/50 px-3 py-2">
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="font-semibold">{test.id} · {test.state} vs {test.against}</span>
                  <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', test.supported ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground')}>
                    {test.p == null ? 'No comparison' : test.supported ? 'Supported' : 'Not supported'}
                  </span>
                </div>
                {test.p != null && <p className="text-[11px] text-muted-foreground num">One-sided Fisher p {test.p.toPrecision(3)}</p>}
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
        {grade && grade.ageBreakdown?.some((row) => row.locked > 0) && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="pb-2 text-left font-semibold">Outcomes by pool age at lock</caption>
              <thead className="text-muted-foreground">
                <tr><th scope="col">State at lock</th><th scope="col">Under 24h</th><th scope="col">24h or older</th><th scope="col">Age unknown</th></tr>
              </thead>
              <tbody>
                {grade.rows.filter((row) => row.locked > 0).map(({ state }) => (
                  <tr key={state} className="border-t">
                    <th scope="row" className="py-2 pr-2 font-medium">{state}</th>
                    {grade.ageBreakdown.filter((row) => row.state === state).map(({ age, locked, read, faded }) => (
                      <td key={age} className="py-2 pr-2 num">
                        {locked === 0 ? '—' : read === 0 ? 'No re-read' : `${count(faded)} of ${count(read)} faded`}
                        {locked > read && <span className="block text-muted-foreground">{count(locked - read)} unread</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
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
                  <p className="text-muted-foreground">{dateTime(forward.pending!.dueAt[index])} UTC</p>
                  <p className="text-muted-foreground">Closes {dateTime(new Date(Date.parse(forward.pending!.dueAt[index]) + methodology.forward.graceHours * 3600000).toISOString())} UTC</p>
                </div>
              ))}
            </div>
          </div>
        )}
        {grade && <Findings lines={grade.text} kinds={grade.text.map((_, index) => (index < grade.tests.length ? 'finding' : 'caveat'))} />}
        {forward?.pendingText?.length ? <Findings lines={forward.pendingText} /> : null}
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
  const liquidity = useLiquidity(snapshot);
  const requestedScope = params.get('scope');
  const scope: PulseScope = requestedScope === 'all' || requestedScope === 'watch' ? requestedScope : 'trending';
  const [lastVisit] = useState(readLastVisit);
  const { data, error, isFetching, isPending, isPaused, failureCount, isPlaceholderData, refetch } = usePulse(compare, scope, snapshot, params.get('since') ?? (snapshot ? undefined : lastVisit));
  const useLatest = Boolean(snapshot && data && !isPlaceholderData && !data.meta.asOf && data.snapshots.length);
  useEffect(() => {
    if (!useLatest) return;
    const next = new URLSearchParams(params);
    next.delete('snapshot');
    next.delete('since');
    navigate({ pathname, search: next.toString(), hash }, { replace: true });
  }, [hash, navigate, params, pathname, useLatest]);
  const loading = !data?.meta.asOf && (isFetching || useLatest || (isPending && !isPaused));
  useEffect(() => {
    if (!snapshot && data?.meta.asOf) writeLastVisit(data.meta.asOf);
  }, [snapshot, data?.meta.asOf]);
  const setOption = (key: string, value: string, fallback: string) => {
    const next = new URLSearchParams(params);
    if (key === 'snapshot') next.delete('since');
    if (value === fallback) next.delete(key); else next.set(key, value);
    setParams(next);
  };
  const changeScope = (value: string) => {
    if (value && value !== scope) setOption('scope', value, 'trending');
  };
  return (
    <div className={cn('flex flex-col gap-3.5 transition-opacity', isPlaceholderData && 'pointer-events-none opacity-60')} aria-busy={loading || isPlaceholderData}>
      {!data?.meta.asOf && <PageHeader question={screenQuestion.pulse} art={{ from: 'CoinGecko snapshot', to: 'Daily brief' }} title="Market Pulse" description="Which Solana tokens changed lifecycle state, the rule each move was recorded by, and whether earlier signals held." />}
      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Market Pulse view">
        <ToggleGroup className="flex-wrap justify-start" type="single" value={scope} onValueChange={changeScope} aria-label="Snapshot coverage">
          <ToggleGroupItem value="trending">CoinGecko Trending</ToggleGroupItem>
          <ToggleGroupItem value="all">All Observed</ToggleGroupItem>
          <ToggleGroupItem value="watch"><Sparkles className="size-4" /> Snapshot Watchlist</ToggleGroupItem>
        </ToggleGroup>
        <span className="ml-auto" />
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
          <MemoryStrip data={data} />
          {data.scope !== 'watch' && liquidity.data?.hot && <HotPanel id="hot" data={liquidity.data} />}
          {data.scope !== 'watch' && liquidity.data?.meta.asOf && <LiquidityMapPanel id="liquidity-map" data={liquidity.data} />}
          {data.read && <LifecycleReadCard id="the-read" read={data.read} title="The read on this snapshot" question="Which Solana tokens changed state, why, and what it means for a position." />}
          {data.outcomes && <DayLaterPanel id="day-later" table={data.outcomes} title="Which tokens hold steady, and what came a day later?" lead={data.regime ? <>
            <RegimeBar regime={data.regime} onPick={(verdict) => navigate(`/screener?regime=${verdict}&sort=regime${data.scope === 'trending' ? '&trending=1' : ''}`)} />
            <RegimeText lines={data.regime.text} />
          </> : undefined} />}
          <section id="outcomes" aria-labelledby="outcomes-title" className="scroll-mt-20">
            <h2 id="outcomes-title" className="mb-0.5 flex items-center gap-2 px-1 text-[15px] font-semibold">Did yesterday’s calls hold?
              <InfoTip>Four checks on the states, each with its own rule in the validation ledger: whether a move survives the next snapshot, whether healthy markets stay quiet, where an earlier snapshot’s states went, and states locked before their outcome.</InfoTip></h2>
            <p className="mb-2 px-1 text-[12.5px] text-muted-foreground">Move held · controls stay quiet · states a day later · locked before the outcome</p>
            <div className="grid gap-3 min-[1024px]:grid-cols-2">
              <MoveConfirmCard confirm={data.confirm} action={data.confirm && data.confirm.held + data.confirm.reverted + data.confirm.onward > 0 &&
                <MarketFindingShare topic="confirm" snapshotId={data.meta.snapshotId ?? null} label="Share move confirmation" scope={data.scope} since={data.confirm.since} />} />
              <ControlsCard controls={data.controls} />
              <TransitionMatrix data={data} />
              <ForwardTest data={data} />
            </div>
          </section>
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 px-1 pt-1" role="status">
            <div className="min-w-0">
              <h2 id="lifecycle-mix" className="flex scroll-mt-20 flex-wrap items-center gap-x-2 text-[15px] font-semibold">Lifecycle mix
                <InfoTip>{data.scope === 'trending'
                  ? 'Unique Solana tokens from CoinGecko’s 24h trending pools in the snapshot.'
                  : data.scope === 'watch' ? 'Tokens in the snapshot’s CoinGecko trending set that qualify for the watchlist.' : 'Unique Solana tokens from trending and new pools, available launch samples, and refreshed known pools in the snapshot.'} Percentage points (pp) compare the shares of two observations; each snapshot uses its own token count.</InfoTip>
                {data.comparison && <span className="text-xs font-normal text-muted-foreground">vs. {dateTime(data.comparison.asOf)} UTC · {count(data.comparison.tokens)} tokens {data.compareLabel ? `(${data.compareLabel})` : ''}</span>}
              </h2>
              {data.comparison?.summary && <Finding kind="change" size="sm" label="Lifecycle mix shift" className="mt-2 inline-block"><Marked text={data.comparison.summary} /></Finding>}
              {data.scope !== 'watch' && <p className="mt-2 max-w-[90ch] text-[13px] leading-relaxed text-foreground/80"><Emphasis text={data.narrative.headline} highlight={data.narrative.highlight} />. <Marked text={data.narrative.body} /></p>}
              <MarkLegend className="mt-2 hidden xl:flex" />
              {data.comparison?.shorter && <p className="mt-0.5 text-xs text-muted-foreground">The {compare}-day baseline is unavailable. Showing the longest available comparison.</p>}
              {!data.comparison && <p className="mt-1 text-xs text-muted-foreground">An earlier snapshot in this coverage is needed to show changes.</p>}
            </div>
            <Link to={screenerPath(data.scope, undefined, snapshot)} className="text-xs font-medium text-primary hover:underline">Open in Token Screener →</Link>
          </div>
          <StateCards data={data} snapshot={snapshot} />
          <SegmentMovesCard data={data} />
          {data.scope === 'watch'
            ? data.watch && <WatchSnapshot watch={data.watch} snapshot={snapshot} />
            : (data.watch || data.goldenHold || data.narrative.notes.length > 0) && (
              <MoreSection title="More from this snapshot" hint="Tokens to watch · Does Golden hold Alive? · Why it matters" anchors={['#watch-snapshot', '#watch-track', '#golden-hold', '#why-it-matters']}>
                {data.watch && <WatchSnapshot watch={data.watch} snapshot={snapshot} />}
                {data.goldenHold && <div id="golden-hold" className="scroll-mt-20"><GoldenHoldCard hold={data.goldenHold} /></div>}
                {data.narrative.notes.length > 0 && <WhyItMatters data={data} />}
              </MoreSection>
            )}
          <NextScreens data={data} onShare={() => setShare(true)} />
          <Attribution asOf={data.meta.asOf} />
          {data.research && <ShareDialog open={share} onOpenChange={setShare} reportId={data.research.id} />}
        </>
      )}
    </div>
  );
}

