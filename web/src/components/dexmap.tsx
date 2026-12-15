import { ArrowDownRight, ArrowUpRight, Network } from 'lucide-react';
import { methodology } from '@shared/methodology';
import type { LiquidityFlow, Metrics, State } from '@shared/types';
import { InfoTip, TokenAvatar, stateColor } from '@/components/common';
import { venue } from '@/components/depth';
import { count, pct, signedPct, usd } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Liquidity by DEX, docs/METHODOLOGY.md#depth-and-category: the tokens of the current Token Screener view as dots on one
 * lane per DEX, placed by their main pool reserve (log scale) and coloured by state. Dashed lines mark the reserve from
 * which the reference position reads Exit High and Medium. Each lane ends with its reserve now and the net change over
 * the Liquidity Flow window for tokens read both times. Counts and sums of the view; no conclusion is drawn here.
 */

type Row = { mint: string; symbol: string; image: string | null; state: State; dex: string; metrics: Pick<Metrics, 'reserveUsd' | 'volume'>; liquidity?: LiquidityFlow | null };

const lanesShown = 7;
const hash = (text: string) => { let value = 0; for (const char of text) value = (value * 31 + char.charCodeAt(0)) >>> 0; return (value % 1000) / 1000; };

export function DexLiquidityMap({ rows, selected, onPick, onDex }: { rows: Row[]; selected?: Row; onPick: (mint: string) => void; onDex: (dex: string) => void }) {
  const pooled = rows.filter((row) => (row.metrics.reserveUsd ?? 0) > 0);
  if (pooled.length < 2) return null;
  const groups = new Map<string, Row[]>();
  for (const row of pooled) groups.set(venue(row.dex), [...(groups.get(venue(row.dex)) ?? []), row]);
  const ranked = [...groups.entries()].map(([name, list]) => ({ name, list, reserve: list.reduce((sum, row) => sum + row.metrics.reserveUsd!, 0) }))
    .sort((a, b) => b.reserve - a.reserve);
  const lanes = ranked.length > lanesShown
    ? [...ranked.slice(0, lanesShown - 1), { name: 'Other', list: ranked.slice(lanesShown - 1).flatMap((lane) => lane.list), reserve: ranked.slice(lanesShown - 1).reduce((sum, lane) => sum + lane.reserve, 0) }]
    : ranked;
  const total = lanes.reduce((sum, lane) => sum + lane.reserve, 0);
  const logs = pooled.map((row) => Math.log10(row.metrics.reserveUsd!));
  const x0 = Math.floor(Math.min(...logs) * 2) / 2;
  const x1 = Math.ceil(Math.max(...logs) * 2) / 2;
  const W = 520, H = 30;
  const x = (reserve: number) => 6 + ((Math.log10(reserve) - x0) / (x1 - x0 || 1)) * (W - 12);
  const thresholds = [
    { reserve: methodology.positionProbeUsd / methodology.exit.high, color: 'var(--alive)', label: `${usd(methodology.positionProbeUsd, 0)} Exit High` },
    { reserve: methodology.positionProbeUsd / methodology.exit.medium, color: '#f5c84c', label: 'Medium' },
  ].filter((line) => Math.log10(line.reserve) > x0 && Math.log10(line.reserve) < x1);
  const ticks = [1, 10, 100, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8].filter((tick) => Math.log10(tick) >= x0 && Math.log10(tick) <= x1);
  const flowOf = (list: Row[]) => {
    const read = list.filter((row) => row.liquidity && row.liquidity.level !== 'Unknown' && row.liquidity.reserveBefore != null && row.liquidity.reserveNow != null);
    const before = read.reduce((sum, row) => sum + row.liquidity!.reserveBefore!, 0);
    const now = read.reduce((sum, row) => sum + row.liquidity!.reserveNow!, 0);
    return {
      read: read.length, net: now - before, change: before > 0 ? now / before - 1 : null,
      inflow: read.filter((row) => row.liquidity!.level === 'Inflow').length, outflow: read.filter((row) => row.liquidity!.level === 'Outflow').length,
      removed: read.filter((row) => row.liquidity!.lp === 'removed').length,
    };
  };
  const selectedLane = selected ? (lanes.find((lane) => lane.list.some((row) => row.mint === selected.mint))?.name ?? null) : null;
  return (
    <section aria-labelledby="dex-map-title" className="rounded-xl border bg-card p-4">
      <h2 id="dex-map-title" className="flex flex-wrap items-center gap-2 text-[15px] font-semibold"><Network className="size-4 text-primary" /> Liquidity by DEX
        <span className="font-normal text-foreground/80">(Filtered Set)</span>
        <InfoTip>{`Each lane is a DEX; each dot a token of this view at its main pool reserve (log scale), coloured by lifecycle state and sized by 24h volume. Dashed lines: the reserve from which a ${usd(methodology.positionProbeUsd, 0)} position reads Exit High and Medium; dots to the right of them are deeper. Right: the lane's reserve now and its net change over ${methodology.liquidityFlow.hours}h for tokens read both times, with Inflow, Outflow and LP removed counts. Click a dot to open the token here, a DEX name to filter by it. Estimate by reserve.`}</InfoTip>
        <span className="ml-auto text-[12px] font-normal text-muted-foreground num">{count(pooled.length)} tokens · {usd(total)} in {count(ranked.length)} DEX</span></h2>
      <p className="mt-0.5 text-[12.5px] text-muted-foreground">Which DEX pools hold this view’s liquidity, how deep its tokens sit there, and where reserve entered or left in {methodology.liquidityFlow.hours}h.</p>
      <div className="mt-3 grid gap-1">
        <div className="grid grid-cols-[8.5rem_minmax(0,1fr)_10.5rem] items-end gap-3 text-[10.5px] text-muted-foreground">
          <span>DEX · tokens · share</span>
          <svg viewBox={`0 0 ${W} 14`} className="w-full" aria-hidden="true">
            {ticks.map((tick) => <text key={tick} x={x(tick)} y={10} textAnchor="middle" fontSize={10} fill="currentColor">{usd(tick, 0)}</text>)}
          </svg>
          <span className="text-right">Reserve · {methodology.liquidityFlow.hours}h net</span>
        </div>
        {lanes.map((lane) => {
          const flow = flowOf(lane.list);
          const maxVolume = Math.max(1, ...lane.list.map((row) => row.metrics.volume.h24 ?? 0));
          const here = lane.name === selectedLane;
          return (
            <div key={lane.name} className={cn('grid grid-cols-[8.5rem_minmax(0,1fr)_10.5rem] items-center gap-3 rounded-md px-1 py-0.5', here && 'bg-primary/[0.07] ring-1 ring-primary/30')}>
              <button type="button" disabled={lane.name === 'Other'} onClick={() => onDex(lane.name)} className="min-w-0 text-left enabled:cursor-pointer enabled:hover:text-primary" title={lane.name === 'Other' ? undefined : `Filter by ${lane.name}`}>
                <span className="block truncate text-[13px] font-semibold">{lane.name}</span>
                <span className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground num">{count(lane.list.length)} · {pct(lane.reserve / total, 0)}
                  <span className="h-1 w-10 overflow-hidden rounded-full bg-muted"><span className="block h-full bg-primary" style={{ width: `${(lane.reserve / total) * 100}%` }} /></span></span>
              </button>
              <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" role="img" aria-label={`${lane.name}: ${lane.list.length} tokens by pool reserve`}>
                <line x1={0} x2={W} y1={H / 2} y2={H / 2} stroke="currentColor" opacity={0.08} />
                {thresholds.map((line) => <line key={line.label} x1={x(line.reserve)} x2={x(line.reserve)} y1={0} y2={H} stroke={line.color} strokeDasharray="3 3" opacity={0.55} />)}
                {lane.list.filter((row) => row.mint !== selected?.mint).map((row) => (
                  <circle key={row.mint} cx={x(row.metrics.reserveUsd!)} cy={4 + hash(row.mint) * (H - 8)} r={1.8 + Math.sqrt((row.metrics.volume.h24 ?? 0) / maxVolume) * 4.5}
                    fill={stateColor[row.state]} fillOpacity={0.55} className="cursor-pointer" onClick={() => onPick(row.mint)}>
                    <title>{`$${row.symbol.toUpperCase()} · ${row.state} · reserve ${usd(row.metrics.reserveUsd)}${row.liquidity && row.liquidity.level !== 'Unknown' ? ` · ${row.liquidity.level} ${signedPct(row.liquidity.change)}` : ''}`}</title>
                  </circle>
                ))}
                {here && selected && (
                  <g>
                    <circle cx={x(selected.metrics.reserveUsd!)} cy={H / 2} r={11} fill="none" stroke="var(--primary)" strokeWidth={2} />
                    <foreignObject x={x(selected.metrics.reserveUsd!) - 9} y={H / 2 - 9} width={18} height={18}><TokenAvatar image={selected.image} symbol={selected.symbol} mint={selected.mint} size={18} /></foreignObject>
                  </g>
                )}
              </svg>
              <span className="text-right text-[11px] leading-tight">
                <span className="block text-[13px] font-semibold num">{usd(lane.reserve)}</span>
                {flow.read > 0 && flow.change != null ? (
                  <span className={cn('flex items-center justify-end gap-0.5 num', flow.net >= 0 ? 'text-inflow' : 'text-outflow')}>
                    {flow.net >= 0 ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}{flow.net >= 0 ? '+' : '−'}{usd(Math.abs(flow.net))} ({signedPct(flow.change)})
                  </span>
                ) : <span className="block text-muted-foreground">No 6h reading</span>}
                {flow.read > 0 && <span className="block text-[10.5px] text-muted-foreground num">{flow.inflow} in · {flow.outflow} out{flow.removed ? ` · ${flow.removed} LP removed` : ''}</span>}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-muted-foreground">
        {(['Golden', 'Alive', 'Reviving', 'Declining', 'Zombie', 'Dormant', 'Unknown'] as State[]).map((state) => <span key={state} className="flex items-center gap-1"><span className="size-2 rounded-full" style={{ background: stateColor[state] }} />{state}</span>)}
        {thresholds.map((line) => <span key={line.label} className="flex items-center gap-1"><span className="h-3 border-l border-dashed" style={{ borderColor: line.color }} />{line.label}</span>)}
      </p>
    </section>
  );
}
