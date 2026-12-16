import { Link } from 'react-router';
import { useTokenIndex } from '@/lib/api';
import { ArrowDownRight, ArrowRight, ArrowUpRight, CircleDashed, Droplets, Minus, Unplug, PlugZap, Users } from 'lucide-react';
import { MarketFindingShare } from '@/screens/ShareDialog';
import { venueReserveMoves } from '@shared/market-flow';
import type { FlowLevel, FlowRow, FlowTrack, LiquidityFlow, LiquidityMap, PoolFlowGroup, PoolFlowMap, State } from '@shared/types';
import { plain } from '@shared/marks';
import { methodology } from '@shared/methodology';
import { Marked, StateBadge, TokenAvatar, stateColor } from '@/components/common';
import { ExternalIcons } from '@/components/external';
import { count, pct, usd } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Liquidity Flow on screen, docs/METHODOLOGY.md#liquidity-flow. Every word that reads the data comes from the server
 * (`tag`, `text`); this file only draws the figures and labels the parts. Interface copy: titles and legends.
 */

export const flowTone: Record<FlowLevel, string> = {
  Inflow: 'text-inflow bg-inflow/12 border-inflow/45',
  Outflow: 'text-outflow bg-outflow/12 border-outflow/45',
  Steady: 'text-foreground/80 bg-white/[0.04] border-border',
  Unknown: 'text-muted-foreground border-dashed border-border/70',
};
export const flowColor: Record<FlowLevel, string> = { Inflow: 'var(--inflow)', Outflow: 'var(--outflow)', Steady: '#7c7f92', Unknown: '#4a4c5a' };
const flowIcon: Record<FlowLevel, typeof Minus> = { Inflow: ArrowUpRight, Outflow: ArrowDownRight, Steady: Minus, Unknown: CircleDashed };

/** Short definition for tooltips: interface copy built from the parameters. */
export const flowDefinition = `Liquidity Flow: the main-pool reserve against the same pool ${methodology.liquidityFlow.hours}h earlier. Inflow at +${pct(methodology.liquidityFlow.move, 0)} or more, Outflow at −${pct(methodology.liquidityFlow.move, 0)} or less. On constant-product pools the change is split into price and depth; depth beyond ±${pct(methodology.liquidityFlow.lpMove, 0)} is liquidity added or removed. No state rule reads it.`;

export function FlowBadge({ flow, className }: { flow: LiquidityFlow; className?: string }) {
  const Icon = flowIcon[flow.level];
  return (
    <span title={flow.text.map(plain).join(' ')} className={cn('inline-flex items-center gap-1 rounded-md border px-1.5 py-[1px] text-[11px] font-semibold leading-4 whitespace-nowrap num', flowTone[flow.level], className)}>
      <Icon className="size-3" />{plain(flow.tag)}
    </span>
  );
}

export function LpChip({ lp, className }: { lp: LiquidityFlow['lp']; className?: string }) {
  if (!lp) return null;
  const Icon = lp === 'removed' ? Unplug : PlugZap;
  return <span className={cn('inline-flex items-center gap-1 rounded-md border px-1.5 py-[1px] text-[10.5px] font-semibold leading-4 whitespace-nowrap', lp === 'removed' ? 'border-zombie/45 bg-zombie/10 text-zombie' : 'border-inflow/45 bg-inflow/10 text-inflow', className)}
    title="Pool depth changed beyond what the price move explains (constant-product pools)"><Icon className="size-3" />LP {lp}</span>;
}

/** A centred bar: the reserve change, clipped at ±50% so one outlier does not flatten the rest. */
export function FlowMeter({ change, className }: { change: number | null; className?: string }) {
  const clipped = change == null ? 0 : Math.max(-0.5, Math.min(0.5, change));
  const width = `${Math.abs(clipped) * 100}%`;
  return (
    <span className={cn('relative flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]', className)} aria-hidden>
      <span className="absolute inset-y-0 left-1/2 w-px bg-white/25" />
      {clipped > 0 && <span className="absolute inset-y-0 left-1/2 rounded-r-full bg-inflow" style={{ width }} />}
      {clipped < 0 && <span className="absolute inset-y-0 right-1/2 rounded-l-full bg-outflow" style={{ width }} />}
    </span>
  );
}

/** Compact flow strip for tiles (Lifecycle Feed, Hot by liquidity): tag, LP mark, meter and the reserve then → now. */
export function FlowStrip({ flow, className }: { flow?: LiquidityFlow; className?: string }) {
  if (!flow || flow.level === 'Unknown') return <span className={cn('flex items-center gap-1.5 rounded-md border border-dashed px-2 py-1 text-[11px] text-muted-foreground', className)}><Droplets className="size-3" />Liquidity not read twice yet</span>;
  return (
    <span title={flow.text.map(plain).join(' ')} className={cn('grid gap-1 rounded-md border bg-white/[0.02] px-2 py-1.5', className)}>
      <span className="flex items-center justify-between gap-2 text-[11px]">
        <span className="flex items-center gap-1"><FlowBadge flow={flow} /><LpChip lp={flow.lp} /></span>
        <span className="text-muted-foreground num">{usd(flow.reserveBefore)} → <b className="text-foreground">{usd(flow.reserveNow)}</b> · {Math.round(flow.hours ?? 0)}h</span>
      </span>
      <FlowMeter change={flow.change} />
    </span>
  );
}

/** Table cell: level, meter, reserve then and now, and the depth or entry marks behind it. */
export function FlowCell({ flow, showEntries = true }: { flow?: LiquidityFlow; showEntries?: boolean }) {
  if (!flow) return <span className="text-[10.5px] text-muted-foreground">—</span>;
  return (
    <span className="flex w-[7.25rem] flex-col items-start gap-1">
      <span className="flex flex-wrap items-center gap-1"><FlowBadge flow={flow} /><LpChip lp={flow.lp} /></span>
      {flow.level !== 'Unknown' && <FlowMeter change={flow.change} />}
      {flow.reserveBefore != null && flow.reserveNow != null
        ? <span className="text-[10.5px] text-muted-foreground num">{usd(flow.reserveBefore)} → {usd(flow.reserveNow)} · {Math.round(flow.hours ?? 0)}h</span>
        : <span className="text-[10.5px] text-muted-foreground">no earlier reading</span>}
      {showEntries && flow.entries && <span className="inline-flex items-center gap-1 text-[10.5px] text-golden num" title="Large entries of the Golden read that still hold"><Users className="size-3" />{flow.entries.held}/{flow.entries.of} large entries hold</span>}
    </span>
  );
}

/** The read behind one token's flow: the generated lines, the reserve before and after, and the price and depth split. */
export function FlowDetail({ flow, className }: { flow: LiquidityFlow; className?: string }) {
  return (
    <section aria-label="Liquidity Flow" className={cn('rounded-lg border p-3', flow.level === 'Inflow' ? 'border-inflow/35 bg-inflow/[0.04]' : flow.level === 'Outflow' ? 'border-outflow/35 bg-outflow/[0.04]' : 'bg-background/40', className)}>
      <p className="flex flex-wrap items-center gap-2 text-[13px] font-semibold"><Droplets className="size-4 text-inflow" /> Liquidity Flow <FlowBadge flow={flow} /><LpChip lp={flow.lp} /></p>
      {flow.level !== 'Unknown' && <div className="mt-2 grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-1 text-[11.5px] num">
        <span className="text-muted-foreground">Then</span><span className="h-2 rounded-full bg-white/15" style={{ width: `${Math.max(4, Math.min(100, ((flow.reserveBefore ?? 0) / Math.max(flow.reserveBefore ?? 0, flow.reserveNow ?? 0, 1)) * 100))}%` }} /><span>{usd(flow.reserveBefore)}</span>
        <span className="text-muted-foreground">Now</span><span className="h-2 rounded-full" style={{ background: flowColor[flow.level], width: `${Math.max(4, Math.min(100, ((flow.reserveNow ?? 0) / Math.max(flow.reserveBefore ?? 0, flow.reserveNow ?? 0, 1)) * 100))}%` }} /><span>{usd(flow.reserveNow)}</span>
      </div>}
      {flow.price != null && flow.depth != null && <div className="mt-2 flex flex-wrap gap-1.5 text-[10.5px]">
        <span className="rounded border px-1.5 py-[1px] num">Price part {flow.price >= 0 ? '+' : '−'}{pct(Math.abs(flow.price))}</span>
        <span className={cn('rounded border px-1.5 py-[1px] num', flow.lp === 'removed' && 'border-zombie/45 text-zombie', flow.lp === 'added' && 'border-inflow/45 text-inflow')}>Depth part {flow.depth >= 0 ? '+' : '−'}{pct(Math.abs(flow.depth))}</span>
      </div>}
      <ul className="mt-2 space-y-1 text-[12px] leading-relaxed text-foreground/90">{flow.text.map((line) => <li key={line}><Marked text={line} /></li>)}</ul>
    </section>
  );
}

function FlowList({ title, rows, level, snapshotId }: { title: string; rows: FlowRow[]; level: FlowLevel; snapshotId: number | null }) {
  const Icon = flowIcon[level];
  return (
    <div className="min-w-0">
      <p className={cn('mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold', level === 'Inflow' ? 'text-inflow' : 'text-outflow')}><Icon className="size-3.5" />{title}</p>
      {rows.length === 0 ? <p className="rounded-lg border border-dashed px-3 py-4 text-center text-[12px] text-muted-foreground">No token in this snapshot.</p>
        : <ul className="grid gap-1.5">{rows.map((row) => (
          <li key={row.mint} className="min-w-0 rounded-lg border bg-background/50 hover:border-primary/50">
            <Link to={`/autopsy/${row.mint}${snapshotId == null ? '' : `?snapshot=${snapshotId}`}`} className="block rounded-lg px-3 pt-2.5 pb-2">
              <span className="flex items-start gap-2">
                <TokenAvatar image={row.image} mint={row.mint} symbol={row.symbol} size={26} />
                <span className="min-w-0 pt-0.5 text-sm font-semibold wrap-anywhere">{row.symbol.toUpperCase()}</span>
              </span>
              <span className="mt-2 flex flex-wrap items-center gap-1.5">
                <StateBadge state={row.state} className="px-1.5 py-0 text-[11px]" />
                {row.golden && row.golden !== 'candidate' && <span className="text-[11px] font-semibold text-golden">{row.golden === 'confirmed' ? 'Golden' : row.golden === 'setup' ? 'Setup' : 'Lost Golden'}</span>}
                <FlowBadge flow={row.flow} />
                <LpChip lp={row.flow.lp} />
              </span>
              <span className="mt-2 block text-xs font-medium num">
                {usd(row.flow.reserveBefore)} → {usd(row.flow.reserveNow)}
              </span>
            </Link>
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t px-3 py-1.5">
              <span className="min-w-0 text-xs text-muted-foreground wrap-anywhere">
                {[row.dex, row.trending ? 'Trending' : null, row.wallets24h == null ? null : `${count(row.wallets24h)} wallets · 24h`].filter(Boolean).join(' · ')}
              </span>
              <ExternalIcons mint={row.mint} pool={row.pool} className="shrink-0" />
            </div>
          </li>
        ))}</ul>}
    </div>
  );
}

/** What became of earlier flows: faded and active share per level, read `outcomeHours` later. */
export function FlowTrackBars({ track, className }: { track: FlowTrack; className?: string }) {
  return (
    <div className={cn('space-y-2', className)}>
      {track.rows.map((row) => {
        const read = row.active + row.faded;
        return (
          <div key={row.level} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-2 text-[11.5px]">
            <span className="font-semibold" style={{ color: flowColor[row.level] }}>{row.level}</span>
            <span className="flex h-2.5 overflow-hidden rounded-full bg-white/[0.06]" title={Object.entries(row.to).map(([state, n]) => `${state} ${n}`).join(' · ')}>
              {(Object.entries(row.to) as [State, number][]).filter(([state]) => state !== 'Unknown').sort(([a], [b]) => (['Golden', 'Alive', 'Reviving', 'Declining', 'Zombie', 'Dormant'].indexOf(a) - ['Golden', 'Alive', 'Reviving', 'Declining', 'Zombie', 'Dormant'].indexOf(b)))
                .map(([state, n]) => <span key={state} style={{ width: `${read ? (n / read) * 100 : 0}%`, background: stateColor[state] }} />)}
            </span>
            <span className="text-muted-foreground num">{read ? `${row.faded} of ${read} faded` : 'none read'}{row.unread ? ` · ${row.unread} unread` : ''}</span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Market Pulse and Daily Research: where liquidity entered and left in this snapshot, by token and DEX, and what became
 * of the tokens read in each flow level earlier.
 */
export function LiquidityMapPanel({ data, className, id }: { data: LiquidityMap; className?: string; id?: string }) {
  const total = data.counts.Inflow + data.counts.Steady + data.counts.Outflow;
  const { shown: dexes } = venueReserveMoves(data.byDex);
  const maxShift = Math.max(...dexes.map((group) => Math.abs(group.delta)), 1);
  return (
    <section id={id} aria-label="Liquidity map" className={cn('panel scroll-mt-20 p-4', className)}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[12px] font-semibold text-inflow"><Droplets className="size-4" /> Liquidity map · last {data.hours}h</p>
          <h2 className="mt-1 text-[18px] leading-tight font-semibold">Where did liquidity enter and leave, and what became of earlier flows?</h2>
        </div>
        <span className="flex flex-wrap items-center gap-2">
          {(data.leaders.added || data.leaders.lost) && <MarketFindingShare topic="leaders" snapshotId={data.snapshotId} label="Share biggest gain and loss" />}
          <Link to={`/screener?flow=Inflow&sort=flow${data.snapshotId == null ? '' : `&snapshot=${data.snapshotId}`}`} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-primary hover:underline">Open in Token Screener <ArrowRight className="size-3.5" /></Link>
        </span>
      </header>
      {total > 0 && <div className="mt-3">
        <div className="flex h-3 overflow-hidden rounded-full" aria-label="Tokens by flow level">
          {(['Inflow', 'Steady', 'Outflow'] as const).map((level) => <span key={level} title={`${level} ${data.counts[level]}`} style={{ width: `${(data.counts[level] / total) * 100}%`, background: flowColor[level] }} />)}
        </div>
        <p className="mt-1 flex flex-wrap gap-x-4 text-[11.5px] text-muted-foreground num">
          {(['Inflow', 'Steady', 'Outflow'] as const).map((level) => <span key={level} className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: flowColor[level] }} />{level} {count(data.counts[level])}</span>)}
          <span>of {count(data.read)} classified tokens read twice</span>
        </p>
      </div>}
      <ul className="mt-3 space-y-1 text-[13px] leading-relaxed">{data.text.map((line) => <li key={line}><Marked text={line} /></li>)}</ul>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <FlowList title="Inflow: USD entered the pool" rows={data.inflow} level="Inflow" snapshotId={data.snapshotId} />
        <FlowList title="Outflow: USD left the pool" rows={data.outflow} level="Outflow" snapshotId={data.snapshotId} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {dexes.length > 0 && <div id="reserve-by-dex" className="min-w-0 scroll-mt-20 rounded-lg border bg-background/40 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12px] font-semibold">Reserve by DEX, then → now in USD</p>
            <MarketFindingShare topic="venues" snapshotId={data.snapshotId} label="Share DEX reserve change" />
          </div>
          <ul className="space-y-1.5">{dexes.map((group) => {
            const shift = group.delta;
            return <li key={group.dex} className="grid grid-cols-[5.5rem_1fr_4.5rem] items-center gap-2 text-[11.5px]">
              <span className="truncate font-medium">{group.dex}</span>
              <span className="relative h-2 rounded-full bg-white/[0.06]"><span className="absolute inset-y-0 left-1/2 w-px bg-white/25" />
                <span className={cn('absolute inset-y-0', shift >= 0 ? 'left-1/2 rounded-r-full bg-inflow' : 'right-1/2 rounded-l-full bg-outflow')} style={{ width: `${(Math.abs(shift) / maxShift) * 50}%` }} /></span>
              <span className={cn('text-right num', shift >= 0 ? 'text-inflow' : 'text-outflow')}>{shift > 0 ? '+' : shift < 0 ? '−' : ''}{usd(Math.abs(shift))}</span>
              <span className="col-span-3 -mt-1 text-[10.5px] text-muted-foreground num">{group.tokens} tokens · {group.inflow} in · {group.outflow} out · {usd(group.before)} → {usd(group.now)}</span>
            </li>;
          })}</ul>
        </div>}
        <div id="liquidity-track" className="min-w-0 scroll-mt-20 rounded-lg border bg-background/40 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12px] font-semibold">Did earlier flows hold? State {methodology.liquidityFlow.outcomeHours}h after the flow</p>
            {data.track?.rows.some((row) => row.active + row.faded > 0) && <MarketFindingShare topic="track" snapshotId={data.snapshotId} label="Share flow track record" />}
          </div>
          {data.track ? <>
            <FlowTrackBars track={data.track} />
            <ul className="mt-2 space-y-1 text-[12px] leading-relaxed text-foreground/85">{data.track.text.map((line) => <li key={line}><Marked text={line} /></li>)}</ul>
          </> : <p className="text-[12px] text-muted-foreground">Not enough snapshot history yet.</p>}
        </div>
      </div>
      {data.removed.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[12px]">
        <span className="font-semibold text-zombie">LP removed:</span>
        {data.removed.map((row) => <Link key={row.mint} to={`/autopsy/${row.mint}${data.snapshotId == null ? '' : `?snapshot=${data.snapshotId}`}`} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 hover:border-primary/50"><TokenAvatar image={row.image} mint={row.mint} symbol={row.symbol} size={16} />{row.symbol.toUpperCase()} <span className="text-zombie num">{row.flow.depth != null ? `−${pct(Math.abs(row.flow.depth))}` : ''}</span></Link>)}
      </div>}
      <p className="mt-3 text-[11px] text-muted-foreground">{data.notices.map(plain).join(' · ')}</p>
    </section>
  );
}

/** Liquidity Flow by mint from the Token Screener rows of the newest snapshot (the same query the shell keeps warm). */
// One map per token list, shared by every caller of the hook.
const flowMaps = new WeakMap<object, Map<string, LiquidityFlow>>();
const noFlows = new Map<string, LiquidityFlow>();
export function useFlowMap() {
  const data = useTokenIndex().data;
  if (!data) return noFlows;
  let map = flowMaps.get(data);
  if (!map) flowMaps.set(data, map = new Map(data.tokens.filter((row) => row.liquidity).map((row) => [row.mint, row.liquidity!])));
  return map;
}

function GroupBars({ title, groups }: { title: string; groups: PoolFlowGroup[] }) {
  const shown = groups.filter((group) => group.before > 0).slice(0, 6);
  const maxShift = Math.max(...shown.map((group) => Math.abs(group.net / group.before)), 0.01);
  return (
    <div className="min-w-0 rounded-lg border bg-background/40 p-3">
      <p className="mb-2 text-[12px] font-semibold">{title}</p>
      {shown.length === 0 ? <p className="text-[12px] text-muted-foreground">No pool read twice yet.</p> : <ul className="space-y-1.5">{shown.map((group) => {
        const shift = group.net / group.before;
        return <li key={group.name} className="grid grid-cols-[6rem_1fr_4.5rem] items-center gap-2 text-[11.5px]">
          <span className="truncate font-medium" title={group.name}>{group.name}</span>
          <span className="relative h-2 rounded-full bg-white/[0.06]"><span className="absolute inset-y-0 left-1/2 w-px bg-white/25" />
            <span className={cn('absolute inset-y-0', shift >= 0 ? 'left-1/2 rounded-r-full bg-inflow' : 'right-1/2 rounded-l-full bg-outflow')} style={{ width: `${(Math.abs(shift) / maxShift) * 50}%` }} /></span>
          <span className={cn('text-right num', shift >= 0 ? 'text-inflow' : 'text-outflow')}>{shift >= 0 ? '+' : '−'}{usd(Math.abs(group.net))}</span>
          <span className="col-span-3 -mt-1 text-[10.5px] text-muted-foreground num">{group.tokens} pools · {group.inflow} in · {group.steady} steady · {group.outflow} out · {usd(group.before)} → {usd(group.now)}</span>
        </li>;
      })}</ul>}
    </div>
  );
}

/**
 * Survival Study: liquidity between pools. Where the reserve went by venue and launchpad, and the tokens whose main pool
 * changed between the two readings. The token-by-token Liquidity map is Market Pulse's.
 */
export function PoolFlowPanel({ data, className, id }: { data: PoolFlowMap; className?: string; id?: string }) {
  return (
    <section id={id} aria-label="Liquidity between pools" className={cn('panel scroll-mt-20 p-4', className)}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[12px] font-semibold text-inflow"><Droplets className="size-4" /> Liquidity between pools · last {data.window != null ? Math.round(data.window) : data.hours}h</p>
          <h2 className="mt-1 text-[18px] leading-tight font-semibold">Which venues and launchpads gained or lost reserve, and which tokens moved to another pool?</h2>
        </div>
        <Link to="/pulse#liquidity-map" className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-primary hover:underline">Token moves on Market Pulse <ArrowRight className="size-3.5" /></Link>
      </header>
      <ul className="mt-3 space-y-1 text-[13px] leading-relaxed">{data.text.map((line) => <li key={line}><Marked text={line} /></li>)}</ul>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <GroupBars title="Net reserve by venue (DEX), then → now" groups={data.venues} />
        <GroupBars title="Net reserve by launchpad, then → now" groups={data.launchpads} />
      </div>
      <div className="mt-4 min-w-0 rounded-lg border bg-background/40 p-3">
        <p className="mb-2 flex flex-wrap items-center gap-2 text-[12px] font-semibold">Main pool changed · {count(data.switches.count)} tokens
          {data.switches.into.slice(0, 4).map((item) => <span key={item.name} className="rounded border px-1.5 py-[1px] text-[10.5px] font-normal text-muted-foreground">into {item.name} {item.tokens}</span>)}</p>
        {data.switches.rows.length === 0 ? <p className="text-[12px] text-muted-foreground">{data.window == null ? 'No earlier snapshot in the window to compare pools with.' : 'No token changed its main pool between the two readings.'}</p>
          : <ul className="grid gap-1.5 lg:grid-cols-2">{data.switches.rows.map((row) => (
            <li key={row.mint} className="flex min-w-0 items-center gap-1.5 rounded-lg border bg-background/50 pr-1.5 hover:border-primary/50">
              <Link to={`/autopsy/${row.mint}${data.snapshotId == null ? '' : `?snapshot=${data.snapshotId}`}`} className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5">
                <TokenAvatar image={row.image} mint={row.mint} symbol={row.symbol} size={24} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="flex items-center gap-1.5"><span className="truncate text-[13px] font-semibold">{row.symbol.toUpperCase()}</span><StateBadge state={row.state} className="px-1.5 py-0 text-[10.5px]" /></span>
                  <span className="block truncate text-[10.5px] text-muted-foreground num">{row.launchpad} · old pool {usd(row.reserveBefore)} → {row.venue} pool {usd(row.reserveNow)}</span>
                </span>
              </Link>
              <ExternalIcons mint={row.mint} pool={row.poolNow} className="shrink-0" />
            </li>
          ))}</ul>}
      </div>
      <p className="mt-3 text-[11px] text-muted-foreground">{data.notices.map(plain).join(' · ')}</p>
    </section>
  );
}
