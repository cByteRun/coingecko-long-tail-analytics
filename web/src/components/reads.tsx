import { useChartWidth } from '@/lib/chart-width';
import { Link } from 'react-router';
import { CalendarClock, Droplets, ShieldCheck, Users } from 'lucide-react';
import { methodology, states } from '@shared/methodology';
import { depthBand, outcomeOf } from '@shared/regime';
import { walletSides } from '@shared/participants';
import type { DurabilityLevel, ExitLevel, FourReads, LiquidityFlow, Metrics, OutcomeTable, ReadMark, RegimeSummary, RegimeVerdict, State } from '@shared/types';
import { InfoTip, Marked, stateColor } from '@/components/common';
import { count, pct, signedPct, usd } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Four reads on screen, docs/METHODOLOGY.md#four-reads: the Token Autopsy decision strip in one row. The same four
 * questions, colours and order on Token Screener, Wallet Check, Market Pulse and Survival Study. React draws the marks
 * from shared/regime.ts; it adds no conclusion of its own.
 */

export const markColor: Record<ReadMark, string> = { good: 'var(--alive)', neutral: '#4fb8ff', risk: 'var(--zombie)', unread: '#5b6670' };
export const verdictInfo: Record<RegimeVerdict, { label: string; color: string; hint: string }> = {
  steady: { label: 'Holds steady', color: 'var(--alive)', hint: `No risk read and at least ${methodology.regime.steadyMarks} good reads` },
  watch: { label: 'Watch', color: '#f5c84c', hint: `Fewer than ${methodology.regime.riskMarks} risk reads, short of steady` },
  risk: { label: 'At risk', color: 'var(--zombie)', hint: `${methodology.regime.riskMarks} or more of the four reads at risk` },
  unread: { label: 'Not read', color: '#8b93a7', hint: `Fewer than ${methodology.regime.minReads} of the four reads` },
};

/** The four questions, in the order of the Token Autopsy decision strip, with the card each one opens. */
export const readKeys = [
  { key: 'who', label: 'Who trades it', icon: Users, anchor: '#who-trades' },
  { key: 'liquidity', label: 'Liquidity', icon: Droplets, anchor: '#liquidity-pulse' },
  { key: 'dayLater', label: 'A day later', icon: CalendarClock, anchor: '#state-outcome' },
  { key: 'hold', label: 'Does it hold', icon: ShieldCheck, anchor: '#state-hold' },
] as const;

const markWord: Record<ReadMark, string> = { good: 'good', neutral: 'neutral', risk: 'risk', unread: 'not read' };

export function RegimeChip({ verdict, className }: { verdict: RegimeVerdict; className?: string }) {
  const info = verdictInfo[verdict];
  return (
    <span title={info.hint} className={cn('inline-flex items-center gap-1 rounded-md border px-1.5 py-[1px] text-[10.5px] font-semibold whitespace-nowrap', className)}
      style={{ color: info.color, borderColor: `color-mix(in srgb, ${info.color} 45%, transparent)`, background: `color-mix(in srgb, ${info.color} 10%, transparent)` }}>{info.label}</span>
  );
}

/** Four small marks in the strip's order, then the verdict. Each mark opens its card in Token Autopsy when `mint` is given. */
export function ReadDots({ reads, mint, verdict = true, className }: { reads: FourReads; mint?: string; verdict?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <span className="flex gap-[3px]" role="img" aria-label={readKeys.map((item) => `${item.label}: ${markWord[reads[item.key]]}`).join(', ')}>
        {readKeys.map((item) => {
          const Icon = item.icon;
          const dot = <span title={`${item.label}: ${markWord[reads[item.key]]}`} className="grid size-[18px] place-items-center rounded-[5px]"
            style={{ background: `color-mix(in srgb, ${markColor[reads[item.key]]} ${reads[item.key] === 'unread' ? 18 : 26}%, transparent)`, color: markColor[reads[item.key]] }}><Icon className="size-3" /></span>;
          return mint ? <Link key={item.key} to={`/autopsy/${mint}${item.anchor}`} onClick={(event) => event.stopPropagation()} className="hover:ring-1 hover:ring-primary/60 rounded-[5px]">{dot}</Link> : <span key={item.key}>{dot}</span>;
        })}
      </span>
      {verdict && <RegimeChip verdict={reads.verdict} />}
    </span>
  );
}

/**
 * The four reads of one token, one line each with the figure behind the mark: wallet sides, Liquidity Flow, what came of
 * the state and depth band a day on, State Durability. For side panels and previews.
 */
export function ReadsPanel({ reads, state, metrics, liquidity, durability, mint, className }: {
  reads: FourReads; state: State | null; metrics?: Pick<Metrics, 'wallets' | 'buyers24h' | 'sellers24h' | 'reserveUsd'> | null;
  liquidity?: LiquidityFlow | null; durability?: DurabilityLevel | null; mint: string; className?: string;
}) {
  const sides = metrics ? walletSides(metrics) : null;
  const band = depthBand(metrics?.reserveUsd);
  const figure: Record<(typeof readKeys)[number]['key'], string> = {
    who: sides ? `${pct(sides.buyOnly, 0)} bought only · ${pct(sides.both, 0)} both ways · ${count(sides.wallets)} wallets 24h` : 'No buyer and seller counts',
    liquidity: !liquidity || liquidity.level === 'Unknown' ? 'No reading 6h earlier' : `${liquidity.level}${liquidity.lp === 'removed' ? ' · LP removed' : liquidity.lp === 'added' ? ' · LP added' : ''} ${signedPct(liquidity.change)}`,
    dayLater: reads.faded ? `${count(reads.faded.k)} of ${count(reads.faded.n)} ${state} tokens${reads.faded.band ? ` at Exit ${reads.faded.band}` : ''} read Dormant or Unknown ${methodology.strip.outcomeHours}h on` : state === 'Dormant' || state === 'Unknown' ? `${state}: not trading now` : 'Too few tokens counted',
    hold: durability && durability !== 'Unknown' ? `State Durability ${durability}` : 'No stored run',
  };
  return (
    <section aria-label="Four reads" className={cn('rounded-lg border p-3', className)}>
      <p className="flex flex-wrap items-center gap-2 text-[13.5px] font-semibold">Four reads <RegimeChip verdict={reads.verdict} />
        <InfoTip>{`The Token Autopsy decision strip in one view. Who trades it: risk when at least ${pct(methodology.signals.cycling, 0)} of 24h wallets bought and sold, good when at least ${pct(methodology.accumulation.buyOnly, 0)} only bought. Liquidity: risk on Outflow or LP removed, good on Inflow. A day later: of observed tokens in the same state and depth band (${band === 'Unknown' ? 'or the state alone' : `a ${usd(methodology.positionProbeUsd, 0)} position at Exit ${band}`}), risk when at least ${pct(methodology.regime.fadeHigh, 0)} read Dormant or Unknown ${methodology.strip.outcomeHours}h on, good at or below ${pct(methodology.regime.fadeLow, 0)}. Does it hold: risk when Unsettled, good when Holding or Settled. Counts of readings, not a probability.`}</InfoTip></p>
      <ul className="mt-2 grid gap-1.5">
        {readKeys.map((item) => {
          const Icon = item.icon;
          const mark = reads[item.key];
          return (
            <li key={item.key}>
              <Link to={`/autopsy/${mint}${item.anchor}`} className="flex items-start gap-2 rounded-md px-1 py-0.5 hover:bg-white/5">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-[5px]" style={{ background: `color-mix(in srgb, ${markColor[mark]} 24%, transparent)`, color: markColor[mark] }}><Icon className="size-3.5" /></span>
                <span className="min-w-0 text-[12px] leading-snug"><span className="font-semibold">{item.label}</span> <span className="text-muted-foreground">· {markWord[mark]}</span>
                  <span className="block text-muted-foreground num">{figure[item.key]}</span></span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Tokens (or value) by four-read verdict as one bar with its legend. Shares come from the API. */
export function RegimeBar({ regime, unit = 'tokens', onPick, className }: { regime: RegimeSummary; unit?: 'tokens' | 'value'; onPick?: (verdict: RegimeVerdict) => void; className?: string }) {
  const groups = regime.groups.filter((group) => group.count > 0);
  return (
    <div className={cn('grid gap-2', className)}>
      <div className="flex h-3.5 w-full gap-px overflow-hidden rounded-full bg-muted" role="img" aria-label={groups.map((group) => `${verdictInfo[group.verdict].label} ${pct(group.share)}`).join(', ')}>
        {groups.map((group) => <span key={group.verdict} style={{ width: `${Math.max(1.5, group.share * 100)}%`, background: verdictInfo[group.verdict].color }} title={`${verdictInfo[group.verdict].label}: ${count(group.count)} · ${pct(group.share)} of ${unit}`} />)}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
        {groups.map((group) => (
          <li key={group.verdict}>
            <button type="button" disabled={!onPick} onClick={() => onPick?.(group.verdict)} className="flex items-center gap-1.5 enabled:cursor-pointer enabled:hover:underline">
              <span className="size-2.5 rounded-full" style={{ background: verdictInfo[group.verdict].color }} />{verdictInfo[group.verdict].label}
              <strong className="num">{count(group.count)}</strong><span className="text-muted-foreground num">{pct(group.share, 0)}{unit === 'value' ? ' of value' : ''}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const shownStates: State[] = ['Golden', 'Alive', 'Reviving', 'Declining', 'Zombie', 'Dormant', 'Unknown'];

/** A day later, by state: each state's tokens by their state a day after their first reading in it. */
export function OutcomeBars({ table, className }: { table: OutcomeTable; className?: string }) {
  const rows = shownStates.map((state) => ({ state, ...outcomeOf(table, state) })).filter((row) => row.n > 0);
  return (
    <div className={cn('grid gap-2', className)}>
      {rows.map((row) => (
        <div key={row.state} className="grid grid-cols-[5.5rem_minmax(0,1fr)_4.5rem] items-center gap-2 text-[12px]">
          <span className="font-semibold" style={{ color: stateColor[row.state] }}>{row.state}</span>
          <span className="flex h-3 gap-px overflow-hidden rounded-full bg-muted" role="img" aria-label={states.filter((s) => row.to[s]).map((s) => `${s} ${row.to[s]}`).join(', ')}>
            {row.n >= methodology.confirmMin && states.filter((s) => row.to[s]).map((s) => <span key={s} title={`${row.state} → ${s} ${methodology.strip.outcomeHours}h on: ${count(row.to[s])} of ${count(row.n)}`} style={{ width: `${(row.to[s] / row.n) * 100}%`, background: stateColor[s] }} />)}
          </span>
          <span className="text-right text-muted-foreground num">{row.n >= methodology.confirmMin ? `${count(row.faded)} of ${count(row.n)}` : `n ${count(row.n)}`}</span>
        </div>
      ))}
      <p className="text-[11px] text-muted-foreground">Right: tokens that read Dormant or Unknown {methodology.strip.outcomeHours}h after their first reading in the state, of those counted. Fewer than {methodology.confirmMin}: not drawn.</p>
    </div>
  );
}

const bands: ExitLevel[] = ['High', 'Medium', 'Low'];

/**
 * Pool depth against what came next: for each active state and Zombie, the share of tokens that read Dormant or Unknown
 * a day later, by the depth band of their first reading (the reference position's Exit level). Cells under `confirmMin`
 * tokens show their count only.
 */
export function DepthMatrix({ table, className }: { table: OutcomeTable; className?: string }) {
  const rows = (['Golden', 'Alive', 'Reviving', 'Declining', 'Zombie'] as State[]).filter((state) => outcomeOf(table, state).n > 0);
  return (
    <div className={cn('grid gap-1.5', className)}>
      <div className="grid grid-cols-[5.5rem_repeat(3,minmax(0,1fr))] gap-1.5 text-[11px] text-muted-foreground">
        <span />{bands.map((band) => <span key={band} className="text-center">Exit {band}<span className="block text-[10px]">{band === 'High' ? 'deep pool' : band === 'Low' ? 'thin pool' : 'middle'}</span></span>)}
      </div>
      {rows.map((state) => (
        <div key={state} className="grid grid-cols-[5.5rem_repeat(3,minmax(0,1fr))] items-stretch gap-1.5">
          <span className="self-center text-[12px] font-semibold" style={{ color: stateColor[state] }}>{state}</span>
          {bands.map((band) => {
            const cell = outcomeOf(table, state, band);
            const enough = cell.n >= methodology.confirmMin;
            const share = enough ? cell.faded / cell.n : null;
            return (
              <span key={band} title={`${state} at Exit ${band}: ${count(cell.faded)} of ${count(cell.n)} read Dormant or Unknown ${methodology.strip.outcomeHours}h on`}
                className="rounded-md border px-1.5 py-1.5 text-center"
                style={share == null ? undefined : { background: `color-mix(in srgb, var(--zombie) ${Math.round(share * 55)}%, color-mix(in srgb, var(--alive) ${Math.round((1 - share) * 22)}%, transparent))` }}>
                <span className="block text-[14px] font-bold num">{share == null ? '—' : pct(share, 0)}</span>
                <span className="block text-[10.5px] text-muted-foreground num">{enough ? `${count(cell.faded)} of ${count(cell.n)}` : `n ${count(cell.n)}`}</span>
              </span>
            );
          })}
        </div>
      ))}
      <p className="text-[11px] text-muted-foreground">Share that read Dormant or Unknown {methodology.strip.outcomeHours}h after their first reading in the state, by pool depth then: the {usd(methodology.positionProbeUsd, 0)} reference position's Exit Capacity, estimate by reserve. Counts over stored history, not a probability.</p>
    </div>
  );
}

export function RegimeText({ lines }: { lines: string[] }) {
  return <>{lines.map((line) => <p key={line} className="text-[13px] leading-relaxed text-foreground/90"><Marked text={line} /></p>)}</>;
}

export interface RegimePoint { mint: string; symbol: string; weight: number; flow: number | null; faded: number | null; reads: FourReads }

/**
 * Regime map: each token where its pool's liquidity moved (x, Liquidity Flow change over its window) against how often
 * tokens of its state and depth read Dormant or Unknown a day later (y). Bubble size is value or volume; colour the verdict.
 * Lower right is where depth grew and the base rate is low; upper left, where depth fell and most faded.
 */
export function RegimeMap({ points, onSelect, height = 280, sizeLabel = 'value' }: { points: RegimePoint[]; onSelect?: (mint: string) => void; height?: number; sizeLabel?: string }) {
  const [chart, W] = useChartWidth<SVGSVGElement>(520);
  const placed = points.filter((point) => point.flow != null && point.faded != null);
  if (!placed.length) return <p className="grid place-items-center text-[12px] text-muted-foreground" style={{ height }}>No token has both a Liquidity Flow reading and a counted base rate yet.</p>;
  const clamp = (value: number) => Math.max(-1, Math.min(1, value));
  const maxW = Math.max(...placed.map((point) => point.weight), 1);
  const H = height, pad = { l: 46, r: 27, t: 12, b: 32 };
  const x = (flow: number) => pad.l + ((clamp(flow) + 1) / 2) * (W - pad.l - pad.r);
  const y = (faded: number) => pad.t + (1 - faded) * (H - pad.t - pad.b);
  const move = methodology.liquidityFlow.move;
  return (
    <div className="grid gap-1.5">
      <svg ref={chart} width="100%" height={H} viewBox={`0 0 ${W} ${H}`} className="block" role="img" aria-label={`Regime map of ${placed.length} tokens`}>
        <rect x={x(-move)} y={pad.t} width={x(move) - x(-move)} height={H - pad.t - pad.b} fill="currentColor" opacity={0.04} />
        <rect x={pad.l} y={y(1)} width={W - pad.l - pad.r} height={y(methodology.regime.fadeHigh) - y(1)} fill="var(--zombie)" opacity={0.06} />
        <rect x={pad.l} y={y(methodology.regime.fadeLow)} width={W - pad.l - pad.r} height={y(0) - y(methodology.regime.fadeLow)} fill="var(--alive)" opacity={0.05} />
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => <g key={tick}><line x1={pad.l} x2={W - pad.r} y1={y(tick)} y2={y(tick)} stroke="currentColor" opacity={0.08} /><text x={pad.l - 6} y={y(tick) + 3} textAnchor="end" fontSize={10} fill="currentColor" opacity={0.55}>{Math.round(tick * 100)}%</text></g>)}
        {[-1, -0.5, 0, 0.5, 1].map((tick) => <text key={tick} x={x(tick)} y={H - pad.b + 14} textAnchor="middle" fontSize={10} fill="currentColor" opacity={0.55}>{tick > 0 ? '+' : ''}{Math.round(tick * 100)}%{Math.abs(tick) === 1 ? '+' : ''}</text>)}
        <text x={(pad.l + W - pad.r) / 2} y={H - 4} textAnchor="middle" fontSize={10.5} fill="currentColor" opacity={0.7}>Liquidity Flow · reserve change in {methodology.liquidityFlow.hours}h</text>
        {[...placed].sort((a, b) => b.weight - a.weight).map((point) => {
          const r = 4 + Math.sqrt(point.weight / maxW) * 14;
          return (
            <g key={point.mint} className={onSelect ? 'cursor-pointer' : undefined} onClick={() => onSelect?.(point.mint)}>
              <circle cx={x(point.flow!)} cy={y(point.faded!)} r={r} fill={verdictInfo[point.reads.verdict].color} fillOpacity={0.35} stroke={verdictInfo[point.reads.verdict].color} strokeWidth={1.2}>
                <title>{`$${point.symbol.toUpperCase()} · ${verdictInfo[point.reads.verdict].label}\nLiquidity ${signedPct(point.flow)} · ${pct(point.faded, 0)} of its state and depth faded a day later\n${sizeLabel} ${usd(point.weight)}`}</title>
              </circle>
              {W >= 500 && r > 13 && <text x={x(point.flow!)} y={y(point.faded!) + 3} textAnchor="middle" fontSize={9.5} fill="currentColor" pointerEvents="none">{point.symbol.slice(0, 6).toUpperCase()}</text>}
            </g>
          );
        })}
      </svg>
      <p className="text-[11px] text-muted-foreground">Up: share of tokens of the same state and pool depth that read Dormant or Unknown {methodology.strip.outcomeHours}h after their first reading (red band from {pct(methodology.regime.fadeHigh, 0)}, green to {pct(methodology.regime.fadeLow, 0)}). Right: reserve rose. Grey band: Steady flow. Size: {sizeLabel}.</p>
    </div>
  );
}

/**
 * A day later, and does depth matter: the outcome table as two halves. Left, each state's tokens by their state a day after
 * the first reading; right, the share that faded by pool depth then. Market Pulse and Survival Study share it.
 */
export function DayLaterPanel({ id, table, lead, title = 'A day later, and does pool depth matter?' }: { id?: string; table: OutcomeTable; lead?: React.ReactNode; title?: string }) {
  return (
    <section id={id} aria-label={title} className="scroll-mt-20 rounded-xl border bg-card p-4">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold">{title}
        <InfoTip>{`For every observed token, its first reading in a state is paired with its reading ${methodology.strip.outcomeHours}h later (within ${methodology.strip.outcomeToleranceHours}h). Pool depth is the ${usd(methodology.positionProbeUsd, 0)} reference position's Exit Capacity at the first reading, estimate by reserve. Stored history since ${table.since ? table.since.slice(0, 10) : 'the first snapshot'}. Counts, not a probability.`}</InfoTip></h2>
      {lead && <div className="mt-1 grid gap-1">{lead}</div>}
      <div className="mt-3 grid gap-5 lg:grid-cols-2">
        <div><p className="mb-2 text-[12px] font-semibold text-muted-foreground">State {methodology.strip.outcomeHours}h after the first reading</p><OutcomeBars table={table} /></div>
        <div><p className="mb-2 text-[12px] font-semibold text-muted-foreground">Faded a day later, by pool depth</p><DepthMatrix table={table} /></div>
      </div>
    </section>
  );
}
