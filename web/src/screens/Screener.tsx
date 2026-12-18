import { useDesktopPreview } from '@/lib/preview-layout';
import { LaunchpadMark } from '@/components/launchpad';
import { findingPath } from '@/components/path';
import { useMemo, useRef, useState } from 'react';
import { LoadingPanel } from '@/components/loading';
import { toggleWatch as updateWatch, useWatchlist } from '@/lib/saved';
import { Link, useSearchParams } from 'react-router';
import {
  ArrowLeftRight, ArrowRight, BarChart3, Bookmark, ChevronDown, ChevronLeft, ChevronRight, Download, Grid2x2, List,
  Search, Share2, SlidersHorizontal, Sparkles, Star, X, Activity, Skull, Check, Droplet, Layers, Rocket, Clock, Database,
  ArrowRightLeft, Crown, TrendingUp, Undo2, RefreshCw, Repeat, Users } from 'lucide-react';
import { Area, AreaChart, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import type { ScreenerPage as ScreenerResponse, State } from '@shared/types';

/** A Token Screener row as `/api/tokens` sends it, without signal evidence. */
type TokenRow = ScreenerResponse['tokens'][number];
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { screenQuestion, Attribution, Empty, InfoTip, PageHeader, SolanaMark, Sparkline, StateBadge, stateColor, Marked, chartTooltipAppearance } from '@/components/common';
import { ConfirmBars } from '@/components/checks';
import { tokenLoadTimeoutSeconds, useTokenChart, useTokenDepth, useTokenMove, useTokens } from '@/lib/api';
import { age, ago, count, dateTime, pct, price, signedPct, time, usd } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ParticipantBreakdown } from '@/components/participants';
import { isAccumulation } from '@shared/participants';
import { plain } from '@shared/marks';
import { methodology } from '@shared/methodology';
import { DurabilityChip } from '@/components/durability';
import type { ExitLevel } from '@shared/types';
import { LifecycleReadCard } from '@/components/read';
import { DexMapShareButton, TokenFindingShare, TokenShareDialog } from './ShareDialog';
import { GradeChip, GradeLegend, GradedAvatar, LensChecks, LensStandouts, StandoutTags } from '@/components/watch';
import { GoldenLadder, GoldenMeter, GoldenStageChip } from '@/components/golden-stage';
import { ExternalButtons, ExternalIcons } from '@/components/external';
import { walletSides } from '@shared/participants';
import { FlowBadge, FlowCell, FlowDetail, LpChip, flowDefinition } from '@/components/liquidity';
import { ArrowDownRight, ArrowUpRight, Unplug, ShieldAlert, ShieldCheck as ShieldOk } from 'lucide-react';
import { fourReads } from '@shared/regime';
import type { FourReads, OutcomeTable } from '@shared/types';
import { ReadDots, ReadsPanel, verdictInfo } from '@/components/reads';
import { DexLiquidityMap } from '@/components/dexmap';
import { CategoryMapCard, PoolDepthCard } from '@/components/depth';

/** The four reads of a row, docs/METHODOLOGY.md#four-reads, computed once per row and outcome table. */
const readCache = new WeakMap<object, FourReads>();
function readsOf(row: TokenRow, table: OutcomeTable | undefined): FourReads {
  let reads = readCache.get(row);
  if (!reads) { reads = fourReads(row, table); readCache.set(row, reads); }
  return reads;
}
const regimeRank = { risk: 3, watch: 2, steady: 1, unread: 0 } as const;

const dexLabel = (id: string) => ({ 'pump-fun': 'Pump.fun', pumpswap: 'PumpSwap', raydium: 'Raydium', 'raydium-clmm': 'Raydium', 'raydium-cp': 'Raydium', 'raydium-launchlab': 'LaunchLab', meteora: 'Meteora', 'meteora-damm-v2': 'Meteora', 'meteora-dbc': 'Meteora DBC', orca: 'Orca' } as Record<string, string>)[id] ?? id;

const levelTone: Record<ExitLevel, string> = { High: 'text-alive', Medium: 'text-declining', Low: 'text-zombie', Unknown: 'text-muted-foreground' };


const gradeRank = { Golden: 3, Revival: 2, Clean: 1 } as const;

type Preset = { label: string; detail: string; icon: typeof Skull; apply: Record<string, string> };

/** Presets grouped by the question each answers: what changed, did it hold, and whose trading it rests on. */
const presetGroups: { question: string; presets: Preset[] }[] = [
  { question: 'Which tokens changed state?', presets: [
    { label: 'State transitions', detail: 'Every recorded move, newest first', icon: ArrowLeftRight, apply: { changed: '1', sort: 'changed' } },
    { label: 'Moved into Zombie', detail: 'Zombie moves with the signals that fired', icon: Skull, apply: { changed: '1', state: 'Zombie', sort: 'changed' } },
    { label: 'Reviving', detail: 'Back from Dormant or Declining on new volume', icon: RefreshCw, apply: { state: 'Reviving', sort: 'changed' } },
  ] },
  { question: 'Did yesterday’s signals hold?', presets: [
    { label: 'Golden · held at T+1', detail: 'Setups confirmed at the next snapshot', icon: Crown, apply: { golden: 'confirmed', sort: 'held' } },
    { label: 'Golden setups', detail: 'All six checks pass; the next snapshot decides', icon: Clock, apply: { golden: 'setup', sort: 'golden' } },
    { label: 'Reverted moves', detail: 'Moves the next snapshot did not keep', icon: Undo2, apply: { check: 'reverted', sort: 'changed' } },
  ] },
  { question: 'On whose trading?', presets: [
    { label: 'Accumulation', detail: `Bought-only ≥ ${pct(methodology.accumulation.buyOnly, 0)} of 24h wallets, ≥ ${methodology.accumulation.ratio}× sold-only`, icon: TrendingUp, apply: { pattern: 'Accumulation', sort: 'wallets' } },
    { label: 'Zombie evidence', detail: 'Repeat trades, two-way wallets, turnover', icon: Repeat, apply: { state: 'Zombie', sort: 'score' } },
    { label: 'Golden candidates', detail: 'Read for Golden, short of a setup', icon: Users, apply: { golden: 'candidate', sort: 'golden' } },
  ] },
  { question: 'Which hold steady, and which are at risk?', presets: [
    { label: 'At risk of a state change', detail: `${methodology.regime.riskMarks}+ of the four reads at risk`, icon: ShieldAlert, apply: { regime: 'risk', sort: 'regime' } },
    { label: 'Holds steady', detail: `No risk read, ${methodology.regime.steadyMarks}+ good`, icon: ShieldOk, apply: { regime: 'steady', sort: 'liquidity' } },
  ] },
  { question: 'Where is liquidity moving?', presets: [
    { label: 'Liquidity inflow', detail: `Reserve +${pct(methodology.liquidityFlow.move, 0)} or more in ${methodology.liquidityFlow.hours}h`, icon: ArrowUpRight, apply: { flow: 'Inflow', sort: 'flow' } },
    { label: 'Liquidity outflow', detail: `Reserve −${pct(methodology.liquidityFlow.move, 0)} or more in ${methodology.liquidityFlow.hours}h`, icon: ArrowDownRight, apply: { flow: 'Outflow', sort: 'outflow' } },
    { label: 'LP removed', detail: 'Depth fell beyond the price move', icon: Unplug, apply: { lp: 'removed', sort: 'outflow' } },
  ] },
];

const stageRank = { confirmed: 4, setup: 3, lost: 2, candidate: 1 } as const;
/** Table columns folded while the side panel is open below 2xl, so flow, exit and Share stay in view: sides, signals, volume, price line. */
const slim = new Set([0, 6, 8, 10, 11]);
const checkLabel = { held: 'Held', reverted: 'Reverted', onward: 'Moved on', pending: 'Pending' } as const;
const goldenLabel = { confirmed: 'Golden · held at T+1', setup: 'Setup · T+1 pending', lost: 'Did not hold', candidate: 'Candidate' } as const;

const coverage = [
  { value: 'any', label: 'All observed tokens', icon: Database },
  { value: '1', label: 'CoinGecko trending', icon: Activity },
  { value: 'watch', label: 'Snapshot watchlist', icon: Sparkles },
];

/** Rows a preset would show in this snapshot. */
function presetCount(data: ScreenerResponse, apply: Record<string, string>, watch: Set<string>) {
  return filterRows(data, new URLSearchParams(apply), watch).length;
}

function useFiltered(data: ScreenerResponse | undefined, params: URLSearchParams, watch: Set<string>) {
  return useMemo(() => (data ? filterRows(data, params, watch) : []), [data, params, watch]);
}

function filterRows(data: ScreenerResponse, params: URLSearchParams, watch: Set<string>) {
  {
    const now = data.meta.asOf ? Date.parse(data.meta.asOf) : Date.now();
    const coverage = params.get('trending');
    const exit = params.get('exit');
    const states = params.get('state')?.split(',').filter(Boolean) ?? [];
    const movedSince = params.get('movedSince');
    const movedTo = params.get('movedTo');
    const minLiq = Number(params.get('minLiq') ?? 0);
    const maxAge = Number(params.get('maxAge') ?? 0);
    const minAge = Number(params.get('minAge') ?? 0);
    const q = params.get('q')?.toLowerCase();
    let rows = data.tokens.filter((row) =>
      (!states.length || states.includes(row.state))
      && (!coverage || (coverage === 'watch' ? !!row.lens : row.trendingRank != null))
      && (!params.get('sector') || row.sector === params.get('sector'))
      && (!params.get('launchpad') || row.launchpad === params.get('launchpad'))
      && (!params.get('dex') || dexLabel(row.dex) === params.get('dex'))
      && (!minLiq || (row.metrics.reserveUsd ?? 0) >= minLiq)
      && (!maxAge || (row.poolCreatedAt && now - Date.parse(row.poolCreatedAt) <= maxAge * 3600000))
      // Survival Study's View cohort: classified launches (sampled at launch, not only from trending) at least minAge days old.
      && (!minAge || (row.poolCreatedAt && now - Date.parse(row.poolCreatedAt) >= minAge * 86400000))
      && (params.get('cohort') !== 'launch' || (row.state !== 'Unknown' && row.sources.some((source) => source !== 'trending')))
      && (!params.get('changed') || row.changedAt != null)
      && (!movedSince || (row.briefMove && (!movedTo || row.briefMove.to === movedTo)))
      && (!exit || row.probe?.level === exit)
      && (params.get('pattern') !== 'Accumulation' || isAccumulation(row))
      && (!params.get('golden') || row.golden?.stage === params.get('golden'))
      && (!params.get('flow') || row.liquidity?.level === params.get('flow'))
      && (!params.get('lp') || row.liquidity?.lp === params.get('lp'))
      && (!params.get('check') || row.moveCheck?.check === params.get('check'))
      && (!params.get('regime') || readsOf(row, data.outcomes).verdict === params.get('regime'))
      && (!params.get('trap') || ((row.metrics.reserveUsd ?? 0) < 20000 && (row.metrics.volume.h24 ?? 0) > 5 * (row.metrics.reserveUsd ?? Infinity)))
      && (!params.get('watch') || watch.has(row.mint))
      && (!params.get('grade') || row.lens?.grade === params.get('grade'))
      && (!params.get('thenState') || row.thenState === params.get('thenState'))
      && (!q || row.symbol.toLowerCase().includes(q) || row.name.toLowerCase().includes(q)));
    const sort = params.get('sort') ?? 'score';
    const key: Record<string, (row: TokenRow) => number> = {
      // Golden, then Revival, then Clean, then 24h price change, as in Daily Research.
      grade: (row) => (row.lens?.grade ? gradeRank[row.lens.grade] : 0) * 1e9 + Math.max(-1e8, Math.min(1e8, row.metrics.priceChange24h ?? -1e8)),
      score: (row) => row.score * 1e12 + (row.metrics.volume.h24 ?? 0),
      changed: (row) => Date.parse(row.briefMove?.at ?? row.changedAt ?? '') || 0,
      volume: (row) => row.metrics.volume.h24 ?? 0,
      liquidity: (row) => row.metrics.reserveUsd ?? 0,
      wallets: (row) => row.metrics.wallets.h24 ?? 0,
      held: (row) => (row.held?.snapshots ?? 0) * 1e6 + (row.golden ? stageRank[row.golden.stage] : 0),
      golden: (row) => (row.golden ? stageRank[row.golden.stage] * 100 + row.golden.met : 0) * 1e12 + (row.metrics.volume.h24 ?? 0),
      newest: (row) => (row.poolCreatedAt ? Date.parse(row.poolCreatedAt) : 0),
      // Liquidity Flow: largest reserve rise first, or largest fall first; tokens without a reading last.
      flow: (row) => row.liquidity?.change ?? -1e9,
      outflow: (row) => (row.liquidity?.change == null ? -1e9 : -row.liquidity.change),
      // Four reads: at risk first, then by the share of tokens of the state and depth that faded a day later.
      regime: (row) => { const reads = readsOf(row, data.outcomes); return regimeRank[reads.verdict] * 1e6 + (reads.faded ? Math.round((reads.faded.k / reads.faded.n) * 1e5) : 0); },
    };
    rows = [...rows].sort((a, b) => (key[sort] ?? key.score)(b) - (key[sort] ?? key.score)(a));
    return rows;
  }
}

function FilterChips({ params, setParams, data, onSave, querySaved }: { params: URLSearchParams; setParams: (next: URLSearchParams) => void; data: ScreenerResponse; onSave: () => void; querySaved: boolean }) {
  const [open, setOpen] = useState(true);
  const chips: [string, string][] = [['chain', 'Chain: Solana']];
  if (params.get('state')) chips.push(['state', `Status: ${params.get('state')!.split(',').join(' + ')}`]);
  if (params.get('trending')) chips.push(['trending', params.get('trending') === 'watch' ? 'Coverage: Snapshot watchlist' : 'Coverage: CoinGecko trending tokens']);
  if (params.get('minAge')) chips.push(['minAge', `Age: ≥ ${params.get('minAge')}d`]);
  if (params.get('cohort') === 'launch') chips.push(['cohort', 'Cohort: classified launches']);
  if (params.get('maxAge')) chips.push(['maxAge', `Age: ≤ ${Number(params.get('maxAge')) >= 48 ? Number(params.get('maxAge')) / 24 + 'd' : params.get('maxAge') + 'h'}`]);
  if (params.get('minLiq')) chips.push(['minLiq', `Min Liquidity: ≥ ${usd(Number(params.get('minLiq')))}`]);
  if (params.get('sector')) chips.push(['sector', `Sector: ${params.get('sector')}`]);
  if (params.get('launchpad')) chips.push(['launchpad', `Launchpad: ${params.get('launchpad')}`]);
  if (params.get('dex')) chips.push(['dex', `DEX: ${params.get('dex')}`]);
  if (params.get('changed')) chips.push(['changed', 'Recorded transitions']);
  const movedSince = params.get('movedSince');
  const movedTo = params.get('movedTo');
  if (movedSince && Number.isFinite(Date.parse(movedSince))) chips.push(['movedSince', `${movedTo ? `Moved to ${movedTo}` : 'Lifecycle moves'} since ${dateTime(movedSince)} UTC`]);
  if (params.get('exit')) chips.push(['exit', 'Exit Capacity: ' + params.get('exit')]);
  if (params.get('pattern')) chips.push(['pattern', 'Trading pattern: ' + params.get('pattern')]);
  if (params.get('flow')) chips.push(['flow', `Liquidity Flow: ${params.get('flow')}`]);
  if (params.get('lp')) chips.push(['lp', `LP ${params.get('lp')}`]);
  if (params.get('golden')) chips.push(['golden', 'Golden: ' + (goldenLabel[params.get('golden') as keyof typeof goldenLabel] ?? params.get('golden'))]);
  if (params.get('check')) chips.push(['check', 'Next snapshot: ' + (checkLabel[params.get('check') as keyof typeof checkLabel] ?? params.get('check'))]);
  if (params.get('trap')) chips.push(['trap', 'Low-liquidity traps']);
  if (params.get('watch')) chips.push(['watch', 'Saved by you']);
  if (params.get('grade')) chips.push(['grade', `Watch grade: ${params.get('grade')}`]);
  if (params.get('thenState')) chips.push(['thenState', `Was ${params.get('thenState')} at the earlier snapshot`]);
  const remove = (key: string) => {
    const next = new URLSearchParams(params);
    next.delete(key);
    if (key === 'movedSince') next.delete('movedTo');
    setParams(next);
  };
  const set = (key: string, value: string) => { const next = new URLSearchParams(params); if (value === 'any') next.delete(key); else next.set(key, value); setParams(next); };
  const options = (pick: (row: TokenRow) => string) => [...new Set(data.tokens.map(pick))].sort();
  const fields = [
    { key: 'state', label: 'Lifecycle state', icon: Activity, values: ['Golden', 'Alive', 'Declining', 'Zombie', 'Dormant', 'Reviving', 'Unknown', 'Zombie,Reviving'] },
    { key: 'check', label: 'Move at next snapshot', icon: ArrowRightLeft, values: ['held', 'reverted', 'onward', 'pending'], names: checkLabel as Record<string, string> },
    { key: 'golden', label: 'Golden stage', icon: Crown, values: ['confirmed', 'setup', 'lost', 'candidate'], names: goldenLabel as Record<string, string> },
    { key: 'sector', label: 'Sector', icon: Layers, values: options((row) => row.sector) },
    { key: 'launchpad', label: 'Launchpad', icon: Rocket, values: options((row) => row.launchpad) },
    { key: 'dex', label: 'Pool DEX', icon: ArrowLeftRight, values: options((row) => dexLabel(row.dex)) },
    { key: 'minLiq', label: 'Min liquidity', icon: Droplet, values: ['1000', '10000', '50000', '100000'] },
    { key: 'maxAge', label: 'Max age (hours)', icon: Clock, values: ['1', '24', '48', '168', '720'] },
    { key: 'exit', label: 'Exit Capacity', icon: BarChart3, values: ['High', 'Medium', 'Low', 'Unknown'] },
    { key: 'flow', label: `Liquidity Flow (${methodology.liquidityFlow.hours}h)`, icon: Droplet, values: ['Inflow', 'Steady', 'Outflow', 'Unknown'] },
    { key: 'pattern', label: 'Trading pattern', icon: TrendingUp, values: ['Accumulation'] },
    { key: 'regime', label: 'Four reads', icon: ShieldAlert, values: ['steady', 'watch', 'risk', 'unread'], names: Object.fromEntries(Object.entries(verdictInfo).map(([key, info]) => [key, info.label])) },
  ] as { key: string; label: string; icon: typeof Activity; values: string[]; names?: Record<string, string> }[];
  return (
    <Card id="token-filters" className="scroll-mt-16 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="flex shrink-0 items-center gap-2 text-[15px] font-semibold"><SlidersHorizontal className="size-4 text-primary" /> Active Filters <span className="font-normal text-muted-foreground num">({chips.length})</span></span>
        <div className="flex min-w-0 flex-1 basis-[150px] flex-wrap gap-2">
          {chips.map(([key, label]) => (
            <span key={key} className="flex min-h-8 max-w-full items-center gap-2 rounded-lg border bg-background/50 px-3 text-[12.5px] [overflow-wrap:anywhere]">{label}
              {key !== 'chain' && <button type="button" onClick={() => remove(key)} className="cursor-pointer text-muted-foreground hover:text-foreground" aria-label={`Remove ${label}`}><X className="size-3.5" /></button>}
            </span>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setParams(new URLSearchParams(params.has('watch') ? { watch: '1' } : {}))} className="text-[12.5px] text-foreground/80 underline underline-offset-2 hover:text-primary cursor-pointer">Clear All</button>
          <Button variant="outline" size="sm" onClick={onSave} aria-pressed={querySaved} className={querySaved ? 'border-primary/45 text-primary' : undefined}>
            {querySaved ? <Check className="signal-enter" /> : <Bookmark />}{querySaved ? 'Query saved' : 'Save Query'}
          </Button>
          <Button variant="outline" size="icon" className="size-8" onClick={() => setOpen(!open)} aria-label="Edit filters" aria-expanded={open}><ChevronDown className={cn('transition-transform', open && 'rotate-180')} /></Button>
        </div>
      </div>
      {open && (
        <div className="mt-3 space-y-3 border-t pt-3">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Snapshot coverage">
            {coverage.map(({ value, label, icon: Icon }) => {
              const current = (params.get('trending') ?? 'any') === value;
              return <Button key={value} size="sm" variant="outline" aria-pressed={current}
                className={cn(current && 'border-primary/55 bg-primary/10 text-primary')}
                onClick={() => set('trending', value)}><Icon />{label}{current && <Check />}</Button>;
            })}
            {data.meta.asOf && <span className="text-xs text-muted-foreground">{dateTime(data.meta.asOf)} UTC</span>}
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            {fields.map(({ key, label, icon: Icon, values, names }) => (
              <div key={key} className="min-w-0">
                <span className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground"><Icon className="size-3.5 text-primary" />{label}</span>
                <Select value={params.get(key) ?? 'any'} onValueChange={(value) => set(key, value)}>
                  <SelectTrigger aria-label={label} className={cn('h-9 w-full text-[13px]', params.has(key) && 'border-primary/55 bg-primary/5')}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Any</SelectItem>
                    {values.filter(Boolean).map((value) => <SelectItem key={value} value={value}>{key === 'minLiq' ? '≥ ' + usd(Number(value)) : names?.[value] ?? value.replaceAll(',', ' + ')}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

const exitBands = [
  { level: 'High', label: 'More room to sell', tone: 'border-alive/30 text-alive' },
  { level: 'Medium', label: 'Some room to sell', tone: 'border-declining/30 text-declining' },
  { level: 'Low', label: 'Little room to sell', tone: 'border-zombie/30 text-zombie' },
  { level: 'Unknown', label: 'Pool value unavailable', tone: 'border-border text-muted-foreground' },
] as const;

function ExitBubbleMap({ rows, selected, onPick }: {
  rows: TokenRow[];
  selected?: string;
  onPick: (mint: string) => void;
}) {
  const states = [...new Set(rows.map((row) => row.state))];
  const sale = usd(methodology.positionProbeUsd, 0);

  return (
    <Card id="exit-bubble-map" className="min-w-0 scroll-mt-16">
      <CardHeader className="flex-wrap gap-2">
        <div>
          <CardTitle>Exit Capacity bubble map</CardTitle>
          <CardDescription className="mt-1">How much room is there for a {sale} sale? A busy token can still have little room to sell.</CardDescription>
        </div>
        <InfoTip>Each bubble is one token matching the current filters. The bands compare {sale} with the value in its main pool. Color shows the lifecycle state. Pool value and sale prices can change after this snapshot.</InfoTip>
      </CardHeader>
      <CardContent className="space-y-3 pt-3">
        <p role="status" className="text-xs text-muted-foreground">{count(rows.length)} tokens match the filters</p>
        {rows.length > 0 && <>
          <ul aria-label="Lifecycle colors" className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {states.map((state) => <li key={state} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2 rounded-full" style={{ background: stateColor[state] }} />{state}
            </li>)}
          </ul>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] items-start gap-2">
            {exitBands.map(({ level, label, tone }) => {
              const tokens = rows.filter((row) => (row.probe?.level ?? 'Unknown') === level);
              return (
                <section key={level} aria-label={`Exit ${level}`} className={cn('min-w-0 rounded-xl border bg-background/40 p-2.5', tone)}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Exit {level}</h3>
                    <span className="text-xs font-medium num">{count(tokens.length)}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{label}</p>
                  {tokens.length > 0 && <ul className="mt-2 flex max-h-72 flex-wrap content-start gap-1.5 overflow-y-auto overscroll-contain p-1">
                    {tokens.map((row) => {
                      const symbol = row.symbol.toUpperCase();
                      const share = row.probe?.share;
                      const detail = `${symbol} · ${row.state} · ${row.sector} · ${dexLabel(row.dex)} · Exit ${level}${share == null ? '' : ` · ${pct(share)} of pool value`}`;
                      return <li key={row.mint}>
                        <button type="button" title={detail} aria-label={`Inspect ${detail}`} aria-pressed={selected === row.mint}
                          onClick={() => onPick(row.mint)}
                          className={cn('grid size-11 cursor-pointer place-items-center rounded-full border text-[10px] font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary hover:brightness-125', selected === row.mint && 'ring-2 ring-foreground')}
                          style={{ borderColor: stateColor[row.state], backgroundColor: `color-mix(in srgb, ${stateColor[row.state]} 18%, transparent)` }}>
                          <span aria-hidden="true" className="max-w-9 truncate">{symbol}</span>
                        </button>
                      </li>;
                    })}
                  </ul>}
                </section>
              );
            })}
          </div>
        </>}
      </CardContent>
    </Card>
  );
}

function Distribution({ rows }: { rows: TokenRow[] }) {
  const counts = (['Golden', 'Zombie', 'Reviving', 'Alive', 'Declining', 'Dormant', 'Unknown'] as State[]).map((state) => ({ state, value: rows.filter((row) => row.state === state).length }))
    .filter((row) => row.value > 0).sort((a, b) => b.value - a.value);
  const top = counts.slice(0, 3);
  const other = counts.slice(3).reduce((sum, row) => sum + row.value, 0);
  const legend = [...top.map((row) => ({ label: row.state, value: row.value, color: stateColor[row.state] })), ...(other ? [{ label: 'Other', value: other, color: '#7d8c85' }] : [])];
  return (
    <Card id="screener-state-distribution" className="h-full">
      <CardHeader><CardTitle className="text-[15px]"><Activity className="size-4 text-primary" /> State Distribution <span className="font-normal text-foreground/80">(Filtered Set)</span> <InfoTip>Lifecycle states of the tokens that pass the active filters.</InfoTip></CardTitle></CardHeader>
      <CardContent className="mt-3 flex flex-1 flex-wrap items-center gap-x-5 gap-y-3">
        <div className="relative h-[120px] w-[120px] shrink-0">
          <ResponsiveContainer><PieChart><Pie isAnimationActive={false} data={legend} dataKey="value" innerRadius={42} outerRadius={58} stroke="none" startAngle={90} endAngle={-270}>{legend.map((row) => <Cell key={row.label} fill={row.color} />)}</Pie></PieChart></ResponsiveContainer>
          <div className="absolute inset-0 grid place-items-center text-center"><div><p className="text-[18px] font-bold num">{count(rows.length)}</p><p className="text-[11px]">Tokens</p></div></div>
        </div>
        <div className="flex min-w-[145px] flex-1 flex-col gap-2 text-[13px]">
          {legend.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-3 whitespace-nowrap"><span className="flex items-center gap-2"><span className="size-2.5 shrink-0 rounded-full" style={{ background: row.color }} />{row.label}</span><span className="num">{pct(row.value / Math.max(rows.length, 1))} <span className="text-muted-foreground">({row.value})</span></span></div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/** The segment a link opened: its name, the snapshot and the window its moves are counted over. Interface copy only. */
function SegmentHeader({ params, asOf }: { params: URLSearchParams; asOf: string }) {
  const since = params.get('movedSince');
  const name = [params.get('launchpad'), params.get('sector'), params.get('state') && `${params.get('state')}`]
    .filter(Boolean).join(' · ') || (params.get('movedTo') ? `Moves to ${params.get('movedTo')}` : 'Lifecycle moves');
  const scope = params.get('trending') === 'watch' ? 'Tokens to watch' : params.get('trending') ? 'CoinGecko Trending' : 'All observed tokens';
  return (
    <section id="screener-segment" aria-label="Segment" className="panel-glow flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3.5">
      <h2 className="text-[20px] leading-tight font-semibold">{name}</h2>
      <p className="text-[12.5px] text-muted-foreground">
        {scope} · snapshot {dateTime(asOf)} UTC · {since ? `moves since ${dateTime(since)} UTC` : 'moves in the 24h before the snapshot'}
      </p>
      <p className="w-full text-[12.5px] text-foreground/75">The moves of this segment and the tokens behind them. Each row opens that move in Token Autopsy.</p>
    </section>
  );
}

/**
 * The selected segment's moves: how many tokens in view moved in the 24h before the snapshot, how many a later
 * snapshot read again, and how many held, per move type. Counts only; each row opens its tokens.
 */
function SegmentSummary({ rows }: { rows: TokenRow[] }) {
  const moved = rows.filter((row) => row.moveCheck);
  const pairs = new Map<string, { from: State; to: State; n: number; read: number; held: number }>();
  for (const row of moved) {
    const { from, to, check } = row.moveCheck!;
    const key = `${from}|${to}`;
    const pair = pairs.get(key) ?? { from, to, n: 0, read: 0, held: 0 };
    pair.n++;
    if (check !== 'pending') pair.read++;
    if (check === 'held') pair.held++;
    pairs.set(key, pair);
  }
  const list = [...pairs.values()].sort((a, b) => b.n - a.n);
  const read = list.reduce((total, pair) => total + pair.read, 0);
  const held = list.reduce((total, pair) => total + pair.held, 0);
  const single = list.length === 1 ? list[0] : null;
  return (
    <Card id="screener-segment-moves" className="h-full">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle className="text-[15px]"><ArrowRightLeft className="size-4 text-primary" /> This segment&apos;s moves <InfoTip>Tokens in the current view whose state moved in the 24h before the snapshot, the moves a later snapshot read again, and those that kept the new state there (Move confirmation). Counts the newest move per token.</InfoTip></CardTitle>
        <CardDescription>{single ? <>{single.from} → {single.to} in this view</> : 'Moves between states in this view, last 24h'}</CardDescription>
      </CardHeader>
      <CardContent className="mt-3 grid gap-3">
        <div className="grid grid-cols-3 gap-2">
          {([['Moved', moved.length, `of ${count(rows.length)} in view`], ['Read again', read, 'by a later snapshot'], ['Held', held, read ? `of ${count(read)} read again` : 'none read yet']] as const).map(([label, value, note]) => (
            <div key={label}><p className="text-[12px] text-foreground/75">{label}</p><p className={cn('text-[24px] leading-tight font-bold num', label === 'Held' && 'text-primary')}>{count(value)}</p><p className="text-[11.5px] text-muted-foreground">{note}</p></div>
          ))}
        </div>
        {list.length > 1 && (
          <ul className="grid gap-1 text-[12px]">
            {list.slice(0, 4).map((pair) => (
              <li key={`${pair.from}|${pair.to}`} className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-2">
                <span className="flex items-center gap-1"><StateBadge state={pair.from} /><ArrowRight className="size-3 text-muted-foreground" /><StateBadge state={pair.to} /><span className="ml-1 text-muted-foreground num">{count(pair.n)}</span></span>
                <span className="text-right text-muted-foreground num"><b className="text-foreground">{count(pair.held)}</b> held of {count(pair.read)}</span>
              </li>
            ))}
          </ul>
        )}
        {!moved.length && <p className="text-[12.5px] text-muted-foreground">No token in this view moved between states in the 24h before the snapshot.</p>}
      </CardContent>
    </Card>
  );
}

function MarketContext({ data, rows }: { data: ScreenerResponse; rows: TokenRow[] }) {
  const series = rows.slice(0, 40).map((row, index) => ({ index, v: row.metrics.volume.h24 ?? 0 })).reverse();
  return (
    <Card className="h-full">
      <CardHeader><CardTitle className="text-[15px]"><BarChart3 className="size-4 text-primary" /> Market Context <span className="font-normal text-foreground/80">(Solana · Last 48h)</span> <InfoTip>Volume of all tracked tokens in the snapshot, launches younger than 48h and Zombie → Reviving transitions recorded in the last 48h. The transition total counts moves between classified states; first classifications out of Unknown are left out.</InfoTip></CardTitle></CardHeader>
      <CardContent className="mt-3 grid flex-1 grid-cols-3 items-center gap-x-3 gap-y-2 2xl:grid-cols-[auto_auto_auto_minmax(60px,1fr)]">
        {([['Total Volume', usd(data.context.volume24h), data.context.volumeChange == null ? '24h' : signedPct(data.context.volumeChange)],
          ['New Tokens', count(data.context.newTokens48h), '≤ 48h old'],
          ['Zombie → Reviving', count(data.context.zombieToReviving48h), `${count(data.context.transitions48h)} transitions`]] as const).map(([label, value, note]) => (
          <div key={label} className="min-w-0 [overflow-wrap:anywhere]">
            <p className="text-[12px] text-foreground/75">{label}</p>
            <p className="mt-0.5 text-[21px] leading-tight font-bold num">{value}</p>
            <p className="mt-0.5 text-[12px] text-alive num">{note}</p>
          </div>
        ))}
        <div className="col-span-full min-w-0 2xl:col-span-1"><ResponsiveContainer width="100%" height={56}><LineChart data={series}><Line isAnimationActive={false} dataKey="v" stroke="#27e38a" dot={false} strokeWidth={2} /></LineChart></ResponsiveContainer></div>
      </CardContent>
    </Card>
  );
}

function ScoreCell({ score }: { score: number }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn('grid h-6 w-8 place-items-center rounded-md text-[13px] font-semibold num', score >= 3 ? 'bg-zombie/20 text-zombie' : score >= 2 ? 'bg-declining/20 text-declining' : 'bg-alive/12 text-alive')}>{score}/5</span>
      <span className="flex gap-[2px]">{[0, 1, 2, 3, 4].map((index) => <span key={index} className={cn('h-3 w-[4px] rounded-[1px]', index < score ? (score >= 3 ? 'bg-zombie' : 'bg-declining') : 'bg-white/15')} />)}</span>
    </span>
  );
}

function StateEvidence({ row }: { row: TokenRow }) {
  return <div className="space-y-1 whitespace-normal wrap-anywhere text-xs leading-relaxed text-foreground/85">
    {row.briefMove && <p><strong>{row.briefMove.from} → {row.briefMove.to}</strong> <span className="text-muted-foreground">· {dateTime(row.briefMove.at)} UTC</span>
      <br /><Marked text={row.briefMove.reason} /></p>}
    {(!row.briefMove || row.briefMove.to !== row.state || row.briefMove.reason !== row.why) &&
      <p>{row.briefMove && <strong>Current {row.state}: </strong>}<Marked text={row.why || row.reason || '—'} /></p>}
  </div>;
}

/** The token's state with the move that led to it and how long ago, so each row reads as a step in its lifecycle. */
function StateMove({ row, now }: { row: TokenRow; now: number }) {
  const move = row.briefMove ?? (row.previousState && row.changedAt ? { from: row.previousState, to: row.state, at: row.changedAt } : null);
  return (
    <span className="flex flex-col items-start gap-1">
      {move && <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
        <span className="size-2 rounded-full" style={{ background: stateColor[move.from] }} />{move.from} <ArrowRight className="size-3" />
      </span>}
      <span className="flex flex-wrap items-center gap-1"><StateBadge state={row.state} icon />{row.golden && row.golden.stage !== 'confirmed' && <GoldenStageChip golden={row.golden} />}</span>
      <span className="text-[10.5px] text-muted-foreground">{move ? `moved ${ago(move.at, now)}` : 'no recorded move'}</span>
    </span>
  );
}

const checkTone: Record<keyof typeof checkLabel, string> = {
  held: 'border-primary/45 bg-primary/10 text-primary', reverted: 'border-zombie/45 bg-zombie/10 text-zombie',
  onward: 'border-declining/45 bg-declining/10 text-declining', pending: 'border-border bg-background/60 text-muted-foreground',
};

/** Did the move hold: what the next snapshot showed, how many later snapshots kept the state, and State Durability. */
function HoldCell({ row }: { row: TokenRow }) {
  const check = row.moveCheck?.check;
  return (
    <span className="flex flex-col items-start gap-1">
      {check ? <span className={cn('rounded-md border px-1.5 py-[1px] text-[10.5px] font-semibold', checkTone[check])} title="What the next snapshot showed for the move of the last 24h">{checkLabel[check]}</span>
        : <span className="text-[10.5px] text-muted-foreground">No move in 24h</span>}
      {row.held && row.held.snapshots > 0 && <span className="text-[10.5px] text-foreground/80 num">kept {row.held.snapshots} snapshots</span>}
      {row.durability && row.durability !== 'Unknown' && <DurabilityChip level={row.durability} />}
    </span>
  );
}

/** Whose trading: the 24h main-pool wallets by side, from CoinGecko counts. Evidence for the state, not a role. */
function SidesCell({ row }: { row: TokenRow }) {
  const sides = walletSides(row.metrics);
  if (!sides) return <span className="text-[10.5px] text-muted-foreground">{count(row.metrics.wallets.h24)} wallets · no sides</span>;
  const parts = [['buyOnly', 'var(--alive)', 'bought only'], ['both', '#a78bfa', 'both ways'], ['sellOnly', 'var(--zombie)', 'sold only']] as const;
  return (
    <span className="flex w-[7.5rem] flex-col gap-1" title={parts.map(([key, , label]) => `${pct(sides[key])} ${label}`).join(' · ')}>
      <span className="flex h-2 overflow-hidden rounded-full bg-muted">{parts.map(([key, color]) => <span key={key} style={{ width: `${sides[key] * 100}%`, background: color }} />)}</span>
      <span className="flex justify-between text-[10.5px] num"><span className="text-alive">{pct(sides.buyOnly, 0)}</span><span className="text-[#a78bfa]">{pct(sides.both, 0)}</span><span className="text-zombie">{pct(sides.sellOnly, 0)}</span></span>
      <span className="text-[10.5px] text-muted-foreground num">{count(sides.wallets)} wallets 24h</span>
    </span>
  );
}

/** Liquidity with the reference position's Exit Capacity as a small supporting mark. */
function LiquidityCell({ row }: { row: TokenRow }) {
  const level = row.probe?.level ?? 'Unknown';
  return (
    <span className="flex flex-col items-end gap-0.5">
      <span className="num">{usd(row.metrics.reserveUsd)}</span>
      <span className={cn('text-[10.5px] num', levelTone[level])} title={`${usd(methodology.positionProbeUsd)} reference position against the pool reserve. Estimate by reserve.`}>
        Exit {level}{row.probe?.share != null && <span className="text-muted-foreground"> · {pct(row.probe.share)}</span>}
      </span>
    </span>
  );
}

function SidePanel({ row, onClose, watch, toggleWatch, snapshot, snapshotId, outcomes, onPick, modal = false }: { row: TokenRow; modal?: boolean; onClose: () => void; watch: Set<string>; toggleWatch: (mint: string) => void; snapshot?: string; snapshotId?: number; outcomes?: OutcomeTable; onPick: (mint: string) => void }) {
  const depth = useTokenDepth(row.mint, snapshotId);
  const historical = !!snapshot;
  // The row's move, pinned with its snapshot, so Autopsy opens that move rather than a later one.
  const rowMove = row.briefMove ?? row.moveCheck ?? null;
  const observationPath = rowMove && snapshotId != null ? findingPath(row.mint, snapshotId, rowMove.at) : `/autopsy/${row.mint}`;
  const move = useTokenMove(row.mint, row.read?.visual.move?.at ? snapshotId : undefined);
  const read = row.read && { ...row.read, pairs: move.data?.read.pairs ?? row.read.pairs };
  const chart = useTokenChart(historical ? undefined : row.mint, row.pool);
  const m = row.metrics;
  const candles = chart.data?.candles ?? [];
  const reserves = chart.data?.reserveHistory ?? [];
  const series = candles.map((candle) => ({ t: candle.t, price: candle.c, reserve: reserves.filter((r) => r.t <= candle.t).at(-1)?.reserve ?? null }));
  if (series.length && reserves.length) series[series.length - 1].reserve = reserves.at(-1)!.reserve;
  const TokenName = modal ? DialogTitle : 'span';
  return (
    <aside className={cn('flex min-h-0 min-w-0 flex-col', !modal && 'panel max-h-[calc(100dvh-var(--chrome-h)-0.5rem-var(--ticker-h)-0.75rem)]')}>
      <header className={cn('flex shrink-0 items-start gap-2.5 p-3.5', modal ? 'border-b pr-12' : 'pb-0')}>
        <GradedAvatar image={row.image} mint={row.mint} symbol={row.symbol} grade={row.lens?.grade} size={40} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5"><TokenName className="max-w-full wrap-anywhere text-[17px] leading-tight font-bold" title={row.name}>{row.name}</TokenName><span className="max-w-full wrap-anywhere text-xs text-muted-foreground">${row.symbol}</span></div>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[12.5px]">
            {(row.briefMove ?? row.moveCheck ?? (row.previousState && row.changedAt ? { from: row.previousState } : null)) && <><StateBadge state={(row.briefMove ?? row.moveCheck ?? { from: row.previousState! }).from} /><ArrowRight className="size-3 text-muted-foreground" /></>}
            <StateBadge state={row.state} icon />
            {row.changedAt && <span className="text-[11.5px] text-muted-foreground">{dateTime(row.changedAt)} UTC</span>}
            <SolanaMark className="ml-auto h-3 w-4" />
          </p>
        </div>
        <button type="button" onClick={() => toggleWatch(row.mint)} aria-pressed={watch.has(row.mint)} aria-label={watch.has(row.mint) ? 'Remove from Watchlist' : 'Add to Watchlist'} className="grid shrink-0 cursor-pointer place-items-center rounded hover:text-primary"><Star className={cn('size-5', watch.has(row.mint) && 'fill-primary text-primary')} /></button>
        {!modal && <button type="button" onClick={onClose} aria-label="Close" className="shrink-0 cursor-pointer"><X className="size-5" /></button>}
      </header>
      <div className={modal ? 'min-h-0 min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain' : 'contents'}
        tabIndex={modal ? 0 : undefined} role={modal ? 'region' : undefined} aria-label={modal ? 'Token evidence' : undefined}>
        <div className="shrink-0 space-y-3 border-b p-3.5">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] items-stretch gap-2 [&>button]:h-auto [&>button]:min-h-9">
            <Button asChild className="h-auto min-h-9 min-w-0 whitespace-normal px-2 text-center text-[13px]">
              <Link to={observationPath}>{historical && !row.briefMove ? 'Open live Autopsy' : 'Open Autopsy'} <ArrowRight /></Link>
            </Button>
            <TokenFindingShare label="Share Token Card" topic="snapshot" mint={row.mint} symbol={row.symbol} snapshotId={snapshotId} />
          </div>
          {((row.liquidity && row.liquidity.level !== 'Unknown') || !!row.golden?.entries?.of) && <div className="flex flex-wrap gap-2">
            {row.liquidity && row.liquidity.level !== 'Unknown' && <TokenFindingShare label="Share reserve change" topic="liquidity" mint={row.mint} symbol={row.symbol} snapshotId={snapshotId} />}
            {!!row.golden?.entries?.of && <TokenFindingShare label="Share Golden checks" topic="golden" mint={row.mint} symbol={row.symbol} snapshotId={snapshotId} />}
          </div>}
          <div role="group" aria-label="Token links" className="space-y-2 rounded-lg border bg-background/45 p-2.5">
            <p className="text-xs font-medium text-muted-foreground">Token links</p>
            <ExternalButtons mint={row.mint} pool={row.pool} />
          </div>
        </div>
        <div className={cn('flex min-h-0 min-w-0 flex-col gap-3 p-3.5', !modal && 'overflow-y-auto')}>
          {/* The read leads: the move, its rule and whose trading; Golden shows its two steps; price and pool context follow. */}
          <div className="grid grid-cols-3 gap-1.5 text-center">
            {([['Next snapshot', row.moveCheck ? checkLabel[row.moveCheck.check] : '—'], ['Kept', row.held ? `${row.held.snapshots} snapshots` : '—'], ['Signals', `${row.score} of ${methodology.signalCount}`]] as const).map(([label, value]) => (
              <div key={label} className="rounded-lg border bg-background/50 px-1.5 py-1.5"><p className="text-[10.5px] text-muted-foreground">{label}</p><p className="text-[13px] font-semibold num">{value}</p></div>
            ))}
          </div>
          {/* The four reads lead, as the Token Autopsy decision strip: each line opens its card there. */}
          <ReadsPanel reads={readsOf(row, outcomes)} state={row.state} metrics={row.metrics} liquidity={row.liquidity} durability={row.durability} mint={row.mint} />
          {row.golden && <GoldenLadder golden={row.golden} compact={row.golden.stage === 'candidate'} />}
          {read ? <LifecycleReadCard compact read={read} title={`The read on $${row.symbol.toUpperCase()}`} traders={<ParticipantBreakdown metrics={row.metrics} state={row.state} />} />
            : <ParticipantBreakdown metrics={row.metrics} state={row.state} />}
          {row.liquidity && <FlowDetail flow={row.liquidity} />}
          {/* The token's pool depth and its place in its category, as Token Autopsy answers 5 and 6. */}
          {depth.data ? <>
            <PoolDepthCard compact depth={depth.data.depth} mint={row.mint} action={depth.data.depth.mainReserve ? <TokenFindingShare label="Share pool depth"
              topic="depth" compact mint={row.mint} symbol={row.symbol} snapshotId={snapshotId} /> : undefined} />
            <CategoryMapCard compact category={depth.data.category} mint={row.mint} onPick={onPick} action={
              depth.data.category.rank != null && depth.data.category.points.length > 1
                ? <TokenFindingShare label="Share depth rank" topic="category" mint={row.mint} symbol={row.symbol} snapshotId={snapshotId} />
                : undefined} />
          </> : depth.isLoading ? <LoadingPanel compact className="min-h-[160px]" title="Reading pools…" detail="The token's DEX pools and its category in this snapshot." /> : null}
          {row.lens && <WatchCard row={row} />}
          <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-t pt-2"><span className="text-[12px] text-muted-foreground">Price</span><span className="text-[18px] font-bold [overflow-wrap:anywhere] num">{price(m.priceUsd)}</span><span className={cn('text-[13px] num', (m.priceChange24h ?? 0) >= 0 ? 'text-alive' : 'text-zombie')}>{signedPct(m.priceChange24h == null ? null : m.priceChange24h / 100)} (24h)</span></p>
          {!historical && <div className="rounded-lg border p-3">
            <p className="flex items-center gap-2 text-[15px] font-semibold"><Activity className="size-4 text-primary" /> Price &amp; Liquidity (48h)</p>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12px]"><span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-primary" />Price</span><span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-dormant" />Liquidity (snapshots)</span></p>
            {series.length < 2 ? (chart.isLoading
              ? <LoadingPanel compact className="mt-2 min-h-[140px]" title="Loading pool candles…" detail="Reading price and reserve history." />
              : <Empty className="mt-2 h-[140px]">No candles for this pool yet.</Empty>) : (
              <ResponsiveContainer width="100%" height={150}>
                <AreaChart data={series} margin={{ top: 8, left: 0, right: 0, bottom: 0 }}>
                  <defs><linearGradient id="pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#27e38a" stopOpacity={0.45} /><stop offset="1" stopColor="#27e38a" stopOpacity={0} /></linearGradient></defs>
                  <XAxis dataKey="t" tickFormatter={(t) => `${Math.round((t - Date.now()) / 3600000)}h`} tick={{ fill: '#93a89d', fontSize: 10.5 }} axisLine={false} tickLine={false} minTickGap={30} />
                  <YAxis yAxisId="p" hide domain={['auto', 'auto']} />
                  <YAxis yAxisId="r" hide domain={['auto', 'auto']} />
                  <ChartTooltip {...chartTooltipAppearance} labelFormatter={(t) => time(t as number)} formatter={(value, name) => [name === 'price' ? price(value as number) : usd(value as number), name]} />
                  <Area isAnimationActive={false} yAxisId="p" dataKey="price" stroke="#27e38a" fill="url(#pg)" strokeWidth={2} />
                  <Line isAnimationActive={false} yAxisId="r" dataKey="reserve" stroke="#9b7bf0" dot={false} strokeWidth={2} connectNulls />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>}
          <div className="grid grid-cols-2 gap-2">
            {[['Liquidity', usd(m.reserveUsd), ''], ['Trades 24h', count(m.trades.h24), ''], ['Volume 24h', usd(m.volume.h24), ''], ['Unique Wallets', count(m.wallets.h24), '']].map(([label, value, kind]) => (
              <div key={label} className="min-w-0 rounded-lg border p-2.5"><p className="text-[12px] text-foreground/80">{label}</p>
                <p className="mt-0.5 flex flex-col gap-1.5 text-[16px] leading-tight font-bold num">
                  <span className={cn('[overflow-wrap:anywhere]', value.length > 10 && 'text-[13px]')}>{value}</span>
                </p></div>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}

/** Why the token is on the watchlist and what makes it interesting, as in Daily Research. */
function WatchCard({ row }: { row: TokenRow }) {
  const lens = row.lens!;
  return (
    <section aria-label="Token to watch" className={cn('rounded-lg border p-3', lens.grade === 'Golden' ? 'border-[#f5c84c]/40 bg-[#f5c84c]/[0.05]' : 'bg-background/40')}>
      <p className="flex flex-wrap items-center gap-2 text-[13px] font-semibold">Token to watch {lens.grade && <GradeChip grade={lens.grade} />}</p>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-foreground/90"><Marked text={lens.reason} /></p>
      <LensChecks lens={lens} className="mt-2 border-t border-border/60 pt-2" />
      <p className="mt-3 text-[12px] font-semibold text-muted-foreground">What makes it interesting</p>
      {lens.standouts.length > 0 && <p className="mt-1 text-[12px] leading-relaxed text-foreground/85"><Marked text={lens.interest} /></p>}
      <div className="mt-2"><LensStandouts lens={lens} /></div>
      <Link to="/research" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">Tokens to watch in Daily Research <ArrowRight className="size-3" /></Link>
    </section>
  );
}

function TokenGrid({ rows, columns, modal, selected, onSelect, watch, onWatch, snapshotId, now, onShare, outcomes }: {
  modal: boolean; outcomes?: OutcomeTable; rows: TokenRow[]; columns: 4 | 8; now: number; selected?: string; onSelect: (mint: string) => void; watch: Set<string>; onWatch: (mint: string) => void; snapshotId?: number;
  onShare?: (row: TokenRow) => void;
}) {
  return <div className="grid gap-3 p-4" style={{
    gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, max(${columns === 8 ? 10 : 12}rem, calc((100% + .75rem) / ${columns} - .75rem))), 1fr))`,
  }}>
    {rows.map((row) => {
      const { metrics } = row;
      const watching = watch.has(row.mint);
      const symbol = row.symbol.toUpperCase();
      return <article key={row.mint} data-token-tile className={cn('signal-enter signal-card flex min-w-0 cursor-pointer flex-col gap-2 rounded-xl border bg-card p-2.5 hover:border-primary/50', row.lens?.grade === 'Golden' && 'border-[#f5c84c]/40 bg-[#f5c84c]/[0.03]', selected === row.mint && 'border-primary ring-1 ring-primary/40')}
        onClick={(event) => {
          if ((event.target as Element).closest('button, a, [role=link]') || window.getSelection()?.toString()) return;
          event.currentTarget.querySelector<HTMLButtonElement>('h3 button')?.focus({ preventScroll: true });
          onSelect(row.mint);
        }}>
        <div className="flex items-center gap-2.5">
          <GradedAvatar image={row.image} mint={row.mint} symbol={symbol} grade={row.lens?.grade} size={32} />
          <div className="min-w-0 flex-1">
            <h3><button type="button" className="block max-w-full cursor-pointer truncate text-left font-semibold hover:text-primary" title={symbol}
              aria-label={`Inspect ${symbol}`} aria-haspopup={modal ? 'dialog' : undefined} aria-pressed={modal ? undefined : selected === row.mint} onClick={() => onSelect(row.mint)}>{symbol}</button></h3>
            <p className="truncate text-xs text-muted-foreground" title={row.name}>{row.name}</p>
          </div>
          <Button variant="ghost" size="icon" className="size-7 shrink-0" aria-pressed={watching} aria-label={`${watching ? 'Remove' : 'Watch'} ${symbol}`} onClick={() => onWatch(row.mint)}><Star className={cn(watching && 'fill-primary text-primary')} /></Button>
        </div>
        <ExternalIcons mint={row.mint} pool={row.pool} className="max-sm:[&_a]:min-h-9 max-sm:[&_a]:min-w-9" />
        <div className="flex-1 rounded-lg border bg-primary/5 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><StateMove row={row} now={now} /><ScoreCell score={row.score} /></div>
          <div className="mt-2">
            <p className="mb-0.5 text-[11px] font-semibold text-muted-foreground">Why this state</p>
            <StateEvidence row={row} />
          </div>
          {row.lens && <div className="mt-2 border-t border-border/60 pt-2">
            <p className="mb-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">Why watch {row.lens.grade && <GradeChip grade={row.lens.grade} />}</p>
            <p className="text-xs leading-relaxed text-foreground/85"><Marked text={row.lens.reason} /></p>
            {row.lens.standouts.length > 0 && <div className="mt-1.5"><StandoutTags lens={row.lens} limit={3} /></div>}
          </div>}
        </div>
        {row.golden && <div className="flex items-center gap-2"><GoldenStageChip golden={row.golden} /><GoldenMeter golden={row.golden} className="flex-1" /></div>}
        <ReadDots reads={readsOf(row, outcomes)} mint={row.mint} className="flex-wrap max-sm:[&_a]:grid max-sm:[&_a]:place-items-center" />
        <div className="flex flex-wrap items-start justify-between gap-2"><HoldCell row={row} /><SidesCell row={row} /></div>
        {row.liquidity && row.liquidity.level !== 'Unknown' && <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted-foreground"><FlowBadge flow={row.liquidity} /><LpChip lp={row.liquidity.lp} /><span className="num">{usd(row.liquidity.reserveBefore)} → {usd(row.liquidity.reserveNow)}</span></div>}
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,4.5rem),1fr))] gap-2 text-xs">
          {[["Pool reserve", usd(metrics.reserveUsd)], ["Exit (" + usd(methodology.positionProbeUsd) + ")", row.probe?.level ?? 'Unknown'], ["24h volume", usd(metrics.volume.h24)]].map(([label, value]) => (
            <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="mt-1 font-semibold num">{value}</dd></div>
          ))}
        </dl>
        <LaunchpadMark name={row.launchpad} dex={dexLabel(row.dex)} compact className="min-w-0 text-xs" />
        <div className="flex flex-wrap gap-2 border-t pt-2">
          {onShare && <Button variant="outline" className="h-10 px-3" aria-label={`Share ${symbol} card`} onClick={() => onShare(row)}><Share2 /> Share</Button>}
          <Button className="h-10 flex-1" asChild><Link to={(row.briefMove ?? row.moveCheck) && snapshotId != null ? findingPath(row.mint, snapshotId, (row.briefMove ?? row.moveCheck)!.at) : `/autopsy/${row.mint}`} aria-label={`Open Autopsy for ${symbol}`}>Open Autopsy <ArrowRight /></Link></Button>
        </div>
      </article>;
    })}
  </div>;
}

export function Screener() {
  const [params, setParams] = useSearchParams();
  const segment = ['sector', 'launchpad', 'movedSince'].some((key) => params.has(key));
  const snapshot = params.get('snapshot') || undefined;
  const movedSince = params.get('movedSince') || undefined;
  // The earlier snapshot of a State Transition Matrix cell and the Market Pulse view it was counted in.
  const then = params.get('then') ? new URLSearchParams({ then: params.get('then')!, thenScope: params.get('thenScope') ?? 'trending' }).toString() : undefined;
  const { data, isFetching, error, refetch } = useTokens(snapshot, movedSince, then);
  const watchedMints = useWatchlist();
  const watch = useMemo(() => new Set(watchedMints), [watchedMints]);
  const [watchError, setWatchError] = useState(false);
  const watching = params.has('watch');
  const absent = watching && data?.meta.asOf ? [...watch].filter((mint) => !data.tokens.some((row) => row.mint === mint)) : [];
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null | false>(null);
  const desktop = useDesktopPreview();
  const previewTrigger = useRef<HTMLElement | null>(null);
  const [saved, setSaved] = useState<string[]>(() => {
    try {
      const items: unknown = JSON.parse(localStorage.getItem('token-pulse-views') ?? '[]');
      return Array.isArray(items) ? items.filter((item): item is string => typeof item === 'string') : [];
    } catch { return []; }
  });
  const [queryNotice, setQueryNotice] = useState('');
  // Token card opened from a table row or a grid card, the same dialog as the side panel.
  const [share, setShare] = useState<{ row: TokenRow; snapshotId?: number }>();
  const layout = params.get('layout');
  const grid = layout === 'grid' || (!desktop && layout !== 'table');
  const columns = params.get('columns') === '8' ? 8 : 4;
  const rows = useFiltered(data, params, watch);
  // Each preset filters the whole snapshot; count them once per data and watchlist, not on every render of the table.
  const presetCounts = useMemo(() => new Map(data ? presetGroups.flatMap(({ presets }) => presets.map(({ label, apply }) => [label, presetCount(data, apply, watch)] as const)) : []), [data, watch]);
  const perPage = grid ? 16 : 10;
  const pages = Math.max(1, Math.ceil(rows.length / perPage));
  const current = Math.min(page, pages);
  const visible = rows.slice((current - 1) * perPage, current * perPage);
  // A token picked on a map may sit outside the filters: it is still read from the snapshot.
  const active = selected === false ? undefined : rows.find((row) => row.mint === selected) ?? data?.tokens.find((row) => row.mint === selected) ?? (desktop && !grid ? visible[0] : undefined);
  const inspect = (mint: string) => {
    if (!desktop && !active && document.activeElement instanceof HTMLElement) previewTrigger.current = document.activeElement;
    setSelected(mint);
  };
  const toggleWatch = (mint: string) => setWatchError(!updateWatch(mint));
  const closePreview = () => setSelected(false);
  const preview = active && <SidePanel key={active.mint} row={active} modal={!desktop} onClose={closePreview} watch={watch}
    toggleWatch={toggleWatch} snapshot={snapshot} snapshotId={data?.snapshotId} outcomes={data?.outcomes} onPick={inspect} />;
  const now = data?.meta.asOf ? Date.parse(data.meta.asOf) : Date.now();
  const update = (next: URLSearchParams) => {
    if (snapshot) next.set('snapshot', snapshot);
    if (layout) next.set('layout', layout);
    if (params.has('columns')) next.set('columns', String(columns));
    setParams(next); setPage(1); setQueryNotice('');
  };
  const applyPreset = (apply: Record<string, string>) => update(new URLSearchParams({ ...apply, ...(watching ? { watch: '1' } : {}) }));
  const query = new URLSearchParams(params);
  query.delete('layout');
  query.delete('columns');
  query.delete('snapshot');
  query.sort();
  const key = query.toString();
  const saveQuery = () => {
    const next = [key, ...saved.filter((item) => item !== key)].slice(0, 8);
    try {
      localStorage.setItem('token-pulse-views', JSON.stringify(next));
      setSaved(next); setQueryNotice('Query saved to Saved Views in this browser.');
    } catch { setQueryNotice('Could not save this query in this browser.'); }
  };
  const exportCsv = () => {
    const header = ['mint', 'symbol', 'state', 'score', 'reserve_usd', 'volume_24h', 'wallets_24h', 'exit_capacity', 'probe_share_of_reserve', 'pool_created_at', 'launchpad', 'dex', 'why', 'watch_grade', 'why_to_watch', 'liquidity_flow', 'reserve_change_6h', 'lp'];
    // CSV carries plain text: marks only highlight snapshot values on screen.
    const lines = rows.map((row) => [row.mint, row.symbol, row.state, row.score, row.metrics.reserveUsd, row.metrics.volume.h24, row.metrics.wallets.h24, row.probe?.level, row.probe?.share, row.poolCreatedAt, row.launchpad, row.dex, plain(row.why), row.lens?.grade, row.lens ? plain(row.lens.reason) : null, row.liquidity?.level, row.liquidity?.change, row.liquidity?.lp]
      .map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(','));
    const url = URL.createObjectURL(new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: `token-pulse-${data?.meta.asOf?.slice(0, 16) ?? 'tokens'}.csv` }).click();
  };

  return (
    <div className="flex flex-col gap-3">
      <PageHeader art={{ from: 'Signals', to: 'Lifecycle state' }} title={watching ? 'My watchlist' : 'Token Screener'} question={watching ? undefined : screenQuestion.screener} description={watching ? 'Saved by you in this browser.' : movedSince ? 'Latest classified move per token in the selected window.' : 'Filter Solana tokens by lifecycle state and trading pattern, then read the rule and the wallets behind each state.'}
        jump={data?.meta.asOf && !watching ? { to: '#token-filters', label: 'Jump to filters' } : undefined}>
        {snapshot && <Button variant="outline" asChild><Link to={`/screener?${new URLSearchParams([...params].filter(([key]) => !['snapshot', 'movedSince', 'movedTo'].includes(key)))}`}>Return to live snapshot</Link></Button>}
        <Button variant="outline" asChild><Link to={watching ? '/screener' : '/watchlist'}><Star />{watching ? 'Browse tokens' : 'Watchlist'}</Link></Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" className="h-10"><Bookmark /> Saved Views <ChevronDown /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Saved queries</DropdownMenuLabel><DropdownMenuSeparator />
            {saved.length === 0 && <DropdownMenuItem disabled>Use “Save Query” to keep a view</DropdownMenuItem>}
            {saved.map((query) => <DropdownMenuItem key={query} onSelect={() => update(new URLSearchParams(query))}>{Array.from(new URLSearchParams(query), ([key, value]) => `${key}: ${value}`).join(' · ') || 'All observed tokens'}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
      </PageHeader>
      {watchError && <p role="status" className="text-sm text-muted-foreground">Could not update the Watchlist in this browser.</p>}
      {watching && watch.size === 0 && <Empty>Use the star in Token Screener or Token Autopsy to add a token.</Empty>}
      {absent.length > 0 && <Card className="p-4"><p className="text-sm font-medium">Saved tokens outside the latest snapshot</p>
        {absent.map((mint) => <div key={mint} className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <Link className="break-all text-primary hover:underline" to={`/autopsy/${mint}`}>{mint}</Link>
          <Button variant="outline" size="sm" onClick={() => toggleWatch(mint)}>Remove</Button>
        </div>)}
      </Card>}
      {!data && isFetching && <LoadingPanel title={snapshot ? 'Loading tokens from the selected snapshot…' : 'Loading tokens from the latest saved snapshot…'} detail="Preparing lifecycle states, pool metrics and filters." wait={`Up to ${tokenLoadTimeoutSeconds}s per attempt`} />}
      {error && (!isFetching || data) && (
        <div className="panel flex flex-wrap items-center gap-3 p-4">
          <p role="status" className="flex-1 text-sm">{data ? 'Showing the last loaded snapshot. Refresh failed.' : 'Could not load tokens.'} {error.message}</p>
          <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>Retry loading tokens</Button>
        </div>
      )}
      {data && !data.meta.asOf && (
        <Empty className="h-[240px]">
          <div className="flex flex-col items-center gap-3">
            <p role="status">No token snapshot has been saved yet. This screen checks again every minute while it is open.</p>
            <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>{isFetching ? 'Checking…' : 'Check now'}</Button>
          </div>
        </Empty>
      )}
      {data?.meta.asOf && (!watching || watch.size > 0) && (
        <div className={cn('grid grid-cols-[minmax(0,1fr)] gap-3', active && 'xl:grid-cols-[minmax(0,1fr)_360px]')}>
          <div className="flex min-w-0 flex-col gap-3">
            {/* Opened from a segment (a sector, launchpad or the moves since a visit): the segment and its moves lead,
                the whole-market headline and the presets step aside so the click shows its own result. */}
            {segment && <SegmentHeader params={params} asOf={data.meta.asOf} />}
            {!segment && <section className="panel-glow relative grid gap-4 overflow-hidden px-5 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
              <div className="relative z-10 flex min-w-0 items-start gap-4">
                <Search className="size-9 shrink-0 text-primary" />
                <div className="min-w-0"><p className="text-[12px] font-semibold text-primary">Which tokens changed state, why, and did the moves hold?</p>
                  <h2 className="mt-1 text-[20px] leading-tight font-semibold"><Marked text={data.context.headline} /></h2>
                  <p className="mt-1.5 text-[12.5px] text-foreground/75">Each row shows the move that led to the state, the signals behind it and how many later snapshots kept it.</p>
                  <button type="button" onClick={() => applyPreset({ changed: '1', sort: 'changed' })} className="mt-2 inline-flex cursor-pointer items-center gap-1 text-[13px] font-semibold text-primary hover:underline">Show tokens that moved <ArrowRight className="size-3.5" /></button></div>
              </div>
              {data.context.confirm && <div className="relative z-10 min-w-0 rounded-lg border bg-background/60 p-3">
                <p className="mb-2 text-[12px] font-semibold">Did the moves hold at the next snapshot?</p>
                <ConfirmBars confirm={data.context.confirm} limit={4} />
              </div>}
            </section>}
            {segment && <div className="grid gap-3 lg:grid-cols-2"><SegmentSummary rows={rows} /><Distribution rows={rows} /></div>}
            {segment && rows.length > 1 && <DexLiquidityMap rows={rows} selected={active} onPick={inspect}
              action={data.snapshotId != null && !watching && <DexMapShareButton snapshot={data.snapshotId} mints={rows.map((row) => row.mint)} query={params.toString()} />}
              onDex={(dex) => { const next = new URLSearchParams(params); next.set('dex', dex); update(next); }} />}
            {!segment && <section id="screener-presets" className="rounded-xl border bg-card p-3" aria-label="Research presets">
              <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Sparkles className="size-4 text-primary" /> Research presets <span className="font-normal text-muted-foreground">· tokens in this snapshot</span></h2>
              {/* Columns follow the section's own width, which the side panel narrows, not the window's. */}
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15.5rem),1fr))] gap-3">
                {presetGroups.map(({ question, presets }) => (
                  <div key={question} className="min-w-0">
                    <p className="mb-1.5 text-[11.5px] font-semibold text-muted-foreground">{question}</p>
                    <div className="grid grid-cols-1 gap-1.5">
                      {presets.map(({ label, detail, icon: Icon, apply }) => {
                        const filterKeys = [...params.keys()].filter((key) => !['snapshot', 'layout', 'columns', 'watch'].includes(key));
                        const current = filterKeys.length === Object.keys(apply).length
                          && Object.entries(apply).every(([key, value]) => params.get(key) === value);
                        const n = presetCounts.get(label) ?? 0;
                        return <button key={label} type="button" aria-pressed={current} onClick={() => applyPreset(apply)}
                          className={cn('flex min-w-0 cursor-pointer items-center gap-2.5 rounded-lg border bg-background/55 px-2.5 py-2 text-left hover:border-primary/55', current && 'border-primary/55 bg-primary/10', !n && 'opacity-60')}>
                          <Icon className={cn('size-4 shrink-0', apply.golden ? 'text-golden' : apply.flow === 'Inflow' ? 'text-inflow' : apply.flow || apply.lp ? 'text-outflow' : 'text-primary')} />
                          <span className="min-w-0 flex-1"><span className="block text-[13px] font-semibold leading-tight">{label}</span><span className="block truncate text-[11px] text-muted-foreground" title={detail}>{detail}</span></span>
                          <span className="shrink-0 rounded-md bg-white/5 px-1.5 text-[12px] font-semibold num">{count(n)}</span>
                          {current && <Check className="size-4 shrink-0 text-primary" />}
                        </button>;
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>}
            <FilterChips params={params} setParams={update} data={data} onSave={saveQuery} querySaved={saved.includes(key)} />
            {!watching && <ExitBubbleMap rows={rows} selected={active?.mint} onPick={inspect} />}
            {queryNotice && <p role="status" className="px-1 text-xs text-muted-foreground">{queryNotice}</p>}
            {!segment && <div className="grid gap-3 lg:grid-cols-2"><SegmentSummary rows={rows} /><Distribution rows={rows} /></div>}
            {!segment && rows.length > 1 && <DexLiquidityMap rows={rows} selected={active} onPick={inspect}
              action={data.snapshotId != null && !watching && <DexMapShareButton snapshot={data.snapshotId} mints={rows.map((row) => row.mint)} query={params.toString()} />}
              onDex={(dex) => { const next = new URLSearchParams(params); next.set('dex', dex); update(next); }} />}
            {/* The whole market, not the filter: folded so it is not read as the segment's result. */}
            <details className="group panel px-4 py-2">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[12.5px] text-muted-foreground hover:text-foreground"><ChevronDown className="size-3.5 transition-transform group-open:rotate-180" /> Whole Solana market context, not this segment</summary>
              <div className="mt-2"><MarketContext data={data} rows={rows} /></div>
            </details>
            <Card id="screener-results" className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle>Tokens <span className="font-normal num">({count(rows.length)})</span> <InfoTip>Anomaly Score counts zombie signals out of 5. Exit Capacity is the level of a {usd(methodology.positionProbeUsd)} position against the main pool reserve: High up to {Math.round(methodology.exit.high * 100)}%, Medium up to {Math.round(methodology.exit.medium * 100)}%, Low above. Estimate by reserve, not an execution simulation. {flowDefinition}</InfoTip></CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={params.get('sort') ?? 'score'} onValueChange={(value) => { const next = new URLSearchParams(params); next.set('sort', value); update(next); }}>
                    <SelectTrigger className="h-8 text-[12.5px]"><span className="text-muted-foreground">Sort by:</span> <SelectValue /></SelectTrigger>
                    <SelectContent>{[['changed', 'Last Transition'], ['held', 'Held longest'], ['golden', 'Golden stage'], ['grade', 'Watch grade'], ['score', 'Anomaly Score'], ['volume', 'Volume 24h'], ['liquidity', 'Liquidity'], ['flow', 'Liquidity inflow'], ['outflow', 'Liquidity outflow'], ['wallets', 'Unique Wallets'], ['newest', 'Newest']].map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
                  </Select>
                  <ToggleGroup type="single" value={grid ? 'grid' : 'table'} aria-label="Token layout" onValueChange={(value) => {
                    if (!value) return;
                    const next = new URLSearchParams(params);
                    if (desktop && value === 'table') next.delete('layout'); else next.set('layout', value);
                    setParams(next); setPage(1);
                  }}>
                    <ToggleGroupItem value="table" aria-label="Table view"><List /></ToggleGroupItem>
                    <ToggleGroupItem value="grid" aria-label="Grid view"><Grid2x2 /></ToggleGroupItem>
                  </ToggleGroup>
                  {grid && <ToggleGroup className="hidden sm:inline-flex" type="single" value={String(columns)} aria-label="Grid columns" onValueChange={(value) => {
                    if (!value) return;
                    const next = new URLSearchParams(params);
                    next.set('columns', value);
                    setParams(next);
                  }}>
                    <ToggleGroupItem value="4" aria-label="4 columns">4 ×</ToggleGroupItem>
                    <ToggleGroupItem value="8" aria-label="8 columns">8 ×</ToggleGroupItem>
                  </ToggleGroup>}
                  <Button variant="outline" size="sm" onClick={exportCsv}><Download /> Export CSV</Button>
                </div>
              </CardHeader>
              {params.get('trending') === 'watch' && <CardContent className="space-y-1.5 pb-2">
                <GradeLegend />
                <p className="text-[11.5px] text-muted-foreground">Trending tokens that are Reviving, or Alive with at most {methodology.watchScore} Zombie signal: the Daily Research rule applied to this snapshot. Ranks compare each token with the snapshot's trending tokens.</p>
              </CardContent>}
              {rows.length === 0 ? <CardContent><Empty className="h-[200px]">No tokens match these filters in the current snapshot.</Empty></CardContent> : grid ? (
                <TokenGrid rows={visible} columns={columns} modal={!desktop} selected={active?.mint} onSelect={inspect} watch={watch} onWatch={toggleWatch} snapshotId={data?.snapshotId} now={now} onShare={(row) => setShare({ row, snapshotId: data.snapshotId })} outcomes={data?.outcomes} />
              ) : (
                <Table className={cn('text-[11.5px]', active && '[&_td]:px-1.5 [&_th]:px-1.5')}>
                  <TableHeader><TableRow>
                    {([['#', 'pl-4'], ['Token'], [movedSince ? 'Move in\nwindow' : 'Lifecycle\nmove'], ['Four reads\nwho · liq · 24h · hold'], ['Rule · why'], ['Did it\nhold?'], ['Whose trading\n(24h sides)'], [`Liquidity flow\n(${methodology.liquidityFlow.hours}h)`], ['Zombie\nsignals'], ['Liquidity\n· exit', 'text-right'], ['Volume 24h', 'text-right'], [''], ['Age', 'pr-4']] as [string, string?][]).map(([label, extra], index) => <TableHead key={label + index} className={cn('h-10 text-[11px] leading-tight whitespace-pre-line', extra, active && slim.has(index) && 'hidden 2xl:table-cell')}>{label}</TableHead>)}
                  </TableRow></TableHeader>
                  <TableBody>
                    {visible.map((row, index) => (
                      <TableRow key={row.mint} onClick={(event) => {
                        if (!desktop) event.currentTarget.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')?.focus({ preventScroll: true });
                        inspect(row.mint);
                      }} data-state={active?.mint === row.mint ? 'selected' : undefined}
                        className={cn('cursor-pointer', (row.state === 'Golden' || row.golden?.stage === 'setup') && 'bg-golden/[0.04]', active?.mint === row.mint && 'outline outline-1 -outline-offset-1 outline-primary/70')}>
                        <TableCell className={cn('pl-4 num', active && 'hidden 2xl:table-cell')}>{(current - 1) * perPage + index + 1}</TableCell>
                        <TableCell><span className="flex items-center gap-2"><GradedAvatar image={row.image} mint={row.mint} symbol={row.symbol} grade={row.lens?.grade ?? (row.state === 'Golden' ? 'Golden' : null)} size={26} /><span className="min-w-0 leading-tight"><span className="block max-w-[88px] truncate font-semibold"><button type="button" aria-label={`Inspect ${row.symbol.toUpperCase()}`} aria-haspopup={desktop ? undefined : 'dialog'} className="block max-w-full cursor-pointer truncate text-left hover:text-primary" onClick={(event) => { event.stopPropagation(); inspect(row.mint); }}>{row.symbol.toUpperCase()}</button></span><span className="block max-w-[88px] truncate text-[11px] text-muted-foreground">{row.name}</span><LaunchpadMark name={row.launchpad} dex={dexLabel(row.dex)} compact className="mt-0.5 max-w-[88px] text-[10.5px] text-muted-foreground" /><ExternalIcons mint={row.mint} pool={row.pool} className="mt-1" /></span></span></TableCell>
                        <TableCell><StateMove row={row} now={now} /></TableCell>
                        <TableCell className="py-2"><ReadDots reads={readsOf(row, data?.outcomes)} mint={row.mint} className="flex-col items-start" /></TableCell>
                        <TableCell className={cn('max-w-[28rem] py-2', active ? 'min-w-[10rem] text-[11px]' : 'w-[30%] min-w-[16rem]')}><StateEvidence row={row} />
                          {row.golden && <div className="mt-1.5 flex items-center gap-2 border-t border-border/50 pt-1.5"><GoldenStageChip golden={row.golden} /><GoldenMeter golden={row.golden} className="w-20" /><span className="text-[10.5px] text-muted-foreground num">{row.golden.met}/{row.golden.of} checks</span></div>}
                          {row.lens && row.lens.standouts.length > 0 && <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{row.lens.grade && <GradeChip grade={row.lens.grade} />}<StandoutTags lens={row.lens} /></div>}
                        </TableCell>
                        <TableCell className="py-2"><HoldCell row={row} /></TableCell>
                        <TableCell className={cn('py-2', active && 'hidden 2xl:table-cell')}><SidesCell row={row} /></TableCell>
                        <TableCell className="py-2"><FlowCell flow={row.liquidity} /></TableCell>
                        <TableCell className={cn(active && 'hidden 2xl:table-cell')}><ScoreCell score={row.score} /></TableCell>
                        <TableCell className="text-right"><LiquidityCell row={row} /></TableCell>
                        <TableCell className={cn('text-right num', active && 'hidden 2xl:table-cell')}>{usd(row.metrics.volume.h24)}</TableCell>
                        <TableCell className={cn(active && 'hidden 2xl:table-cell')}><Sparkline values={row.metrics.pricePath} color={(row.metrics.priceChange24h ?? 0) >= 0 ? '#27e38a' : '#f0566b'} width={44} height={20} /></TableCell>
                        <TableCell className="pr-4"><span className="flex items-center gap-1"><span className="num">{age(row.poolCreatedAt, now).split(' ')[0]}</span>
                          <Button variant="ghost" size="icon" className="size-7" aria-label={`Share ${row.symbol.toUpperCase()} card`} title="Share Token Card" onClick={(event) => { event.stopPropagation(); setShare({ row, snapshotId: data.snapshotId }); }}><Share2 /></Button></span></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]">
                <span>Showing {rows.length ? (current - 1) * perPage + 1 : 0}–{Math.min(current * perPage, rows.length)} of {count(rows.length)} tokens</span>
                <span className="flex items-center gap-2 sm:gap-1">
                  <Button variant="outline" size="icon" aria-label="Previous page" className="size-8" disabled={current === 1} onClick={() => setPage(current - 1)}><ChevronLeft /></Button>
                  <span className="text-xs tabular-nums sm:hidden">Page {current} of {pages}</span>
                  {[...new Set([1, 2, 3, 4, 5, pages].filter((value) => value <= pages))].map((value, index, list) => (
                    <span key={value} className="hidden items-center sm:flex">
                      {index > 0 && value - list[index - 1] > 1 && <span className="px-1">…</span>}
                      <button type="button" onClick={() => setPage(value)} className={cn('grid size-8 place-items-center rounded-md cursor-pointer num', value === current ? 'bg-primary font-semibold text-primary-foreground' : 'hover:bg-accent')}>{value}</button>
                    </span>
                  ))}
                  <Button variant="outline" size="icon" aria-label="Next page" className="size-8" disabled={current === pages} onClick={() => setPage(current + 1)}><ChevronRight /></Button>
                </span>
              </div>
            </Card>
            <Attribution asOf={data.meta.asOf} />
            {share && <TokenShareDialog mint={share.row.mint} symbol={share.row.symbol} snapshotId={share.snapshotId} topic="snapshot" open onOpenChange={(open) => { if (!open) setShare(undefined); }} />}
          </div>
          {desktop ? preview && <div className="sticky top-[calc(var(--chrome-h)+0.5rem)] min-w-0 self-start">{preview}</div> : (
            <Dialog open={!!preview} onOpenChange={(open) => { if (!open) closePreview(); }}>
              {preview && <DialogContent aria-describedby={undefined}
                className="max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1rem)] max-w-xl flex flex-col gap-0 overflow-hidden p-0 sm:max-w-xl sm:p-0"
                onCloseAutoFocus={(event) => { event.preventDefault(); previewTrigger.current?.focus({ preventScroll: true }); }}>
                {preview}
              </DialogContent>}
            </Dialog>
          )}
        </div>
      )}
    </div>
  );
}
