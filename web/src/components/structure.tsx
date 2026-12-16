import { ArrowRight, ChevronDown, Network, Radar, Users } from 'lucide-react';
import type { AutopsySources, Signal, StructureRead, StructureWindow } from '@shared/types';
import { ProviderMark } from './external';
import { solscanTx } from '@shared/links';
import { methodology } from '@shared/methodology';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Finding, InfoTip, Marked, SourceTag } from '@/components/common';
import { count, pct, shortAddress, time, usd } from '@/lib/format';
import { cn } from '@/lib/utils';

const fired = '#f5c84c';
const tone = { top5: '#4fb8ff', twoSided: '#a78bfa', oneWay: '#f5c84c' } as const;

/** How a signal's value and threshold print, in the units of the pool row beside it. */
const unit: Record<Signal['key'], (value: number) => string> = {
  turnover: (value) => `${Number(value.toFixed(1))}×`, repetition: (value) => `${Number(value.toFixed(1))}`,
  cycling: (value) => pct(value, 0), noExpansion: (value) => pct(value, 0), concentration: (value) => pct(value, 0),
};

/**
 * The Zombie Detector measures a pool row stands for, so a reading sits next to its signal. Cycling has no pool row
 * (it counts wallets, not volume) and is drawn from the signal alone; concentration sits on the trade sample.
 */
const signalRow: { signal: Signal['key']; row?: string; label: string }[] = [
  { signal: 'turnover', row: 'turnover', label: 'Volume ÷ reserve, 24h' },
  { signal: 'repetition', row: 'perWallet', label: 'Trades per wallet, 24h' },
  { signal: 'cycling', label: 'Wallets that bought and sold, 24h' },
  { signal: 'noExpansion', row: 'recent', label: 'Wallets of the last 6h ÷ 24h' },
];

const SignalState = ({ hit }: { hit: boolean }) => <span style={hit ? { color: fired } : undefined}>{hit ? 'fired' : 'not fired'}</span>;

/** A 0–100% share with an optional earlier reading (hollow dot) and an optional signal cutoff (tick). */
function ShareMeter({ label, wallets, now, before, color, signal }: {
  label: string; wallets?: number; now: number | null; before?: number | null; color: string; signal?: Signal;
}) {
  return (
    <div className="grid gap-1">
      <div className="flex items-baseline justify-between gap-2 text-[12px]">
        <span className="text-foreground/85">{label}{wallets != null && <span className="text-muted-foreground num"> · {count(wallets)} wallets</span>}</span>
        <span className="flex items-baseline gap-1.5 num">
          {before != null && <><span className="text-muted-foreground">{pct(before, 0)}</span><ArrowRight className="size-3 self-center text-muted-foreground" /></>}
          <b className="text-[15px]" style={{ color }}>{pct(now, 0)}</b>
        </span>
      </div>
      <div className="relative h-2.5 rounded-full bg-muted">
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(now ?? 0) * 100}%`, background: color }} />
        {before != null && <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-background" style={{ left: `${before * 100}%`, borderColor: color }} title={`Before the move: ${pct(before, 0)}`} />}
        {signal && <span className="absolute -inset-y-1 w-0.5 rounded bg-foreground/70" style={{ left: `${signal.threshold * 100}%` }} />}
      </div>
      {signal && <p className="text-[10.5px] text-muted-foreground">Signal: {signal.label} at {unit[signal.key](signal.threshold)} · <SignalState hit={signal.hit} /></p>}
    </div>
  );
}

/** Who made the volume in the CoinGecko trade sample: shares of volume, before and after the move when it splits. */
function WhoTraded({ windows, concentration, readAt, kept, sides, complete }: { windows: StructureWindow[]; concentration?: Signal; readAt?: string | null; kept?: boolean; sides?: { before: number; after: number }; complete?: boolean }) {
  const now = windows.at(-1)!;
  const before = windows.length > 1 ? windows[0] : null;
  return (
    <section className="grid content-start gap-3 rounded-xl border bg-background/45 p-3.5">
      <header>
        <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tracking-[.08em] text-muted-foreground uppercase"><Users className="size-3.5 text-primary" /> Who made the volume <SourceTag kind={kept ? 'kept' : 'live'} at={readAt} className="tracking-normal normal-case" /></p>
        <p className="mt-0.5 text-[11.5px] text-muted-foreground num">
          {before
            ? <>{complete ? 'Every listed trade of the window' : 'Trade sample'}, split at the move: {count(before.trades)} trades before, {count(now.trades)} after</>
            : <>{complete ? `all ${count(now.trades)} listed trades` : `${count(now.trades)} sampled trades`} · {count(now.wallets)} wallets · {usd(now.volumeUsd)} · {time(now.from)}–{time(now.to)} UTC</>}
        </p>
        {!before && sides && sides.before > 0 && (
          <p className="mt-1 text-[11px] text-muted-foreground num">At the move: {count(sides.before)} trades before, {count(sides.after)} after. Sides are compared from {count(methodology.structure.compareMinTrades)} trades each.</p>
        )}
      </header>
      <ShareMeter label="Five busiest wallets" now={now.top5Share} before={before?.top5Share} color={tone.top5} signal={concentration} />
      <ShareMeter label="Two-sided wallets" wallets={now.twoSidedWallets} now={now.twoSidedShare} before={before?.twoSidedShare} color={tone.twoSided} />
      <ShareMeter label="One-way repeat wallets" wallets={now.oneWayWallets} now={now.oneWayShare} before={before?.oneWayShare} color={tone.oneWay} />
      {before && <p className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground"><span className="size-2.5 rounded-full border-2 border-foreground/60" /> before the move <span className="ml-2 h-1.5 w-4 rounded-full bg-foreground/60" /> after it</p>}
      {now.examples.length > 0 && (
        <div className="grid gap-1 border-t pt-2.5">
          <p className="text-[10.5px] font-semibold tracking-[.06em] text-muted-foreground uppercase">Check on Solscan</p>
          {now.examples.filter((example) => solscanTx(example.tx)).map((example) => (
            <a key={`${example.kind}-${example.tx}`} href={solscanTx(example.tx)!} target="_blank" rel="noreferrer" aria-label={`Open ${example.kind.toLowerCase()} transaction on Solscan`}
              className="group flex items-center gap-2 rounded-md border px-2 py-1 text-[11.5px] hover:border-primary/50">
              <span className="size-2 shrink-0 rounded-full" style={{ background: example.kind === 'Busiest wallet' ? tone.top5 : example.kind === 'Two-sided wallet' ? tone.twoSided : tone.oneWay }} />
              <span className="text-foreground/85">{example.kind}</span>
              <span className="font-mono text-muted-foreground">{shortAddress(example.wallet)}</span>
              <span className={cn('ml-auto num', example.side === 'buy' ? 'text-alive' : 'text-zombie')}>{example.side} {usd(example.usd)}</span>
              <ProviderMark provider="solscan" size={14} /><span className="hidden sm:inline">Solscan</span>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}

/** Before → At move, printed only when a move is recorded and either reading exists. */
function MoveReadings({ row }: { row: StructureRead['rows'][number] }) {
  if (!row.before && !row.at) return null;
  return <span className="num">{row.before ?? '—'} → <span className={cn(row.changed && 'font-semibold text-[#f5c84c]')}>{row.at ?? '—'}</span> at move</span>;
}

/** One Zombie Detector measure now against its cutoff (mid-bar; twice the cutoff fills the bar). */
function SignalGauge({ label, signal, row, moved }: { label: string; signal: Signal; row?: StructureRead['rows'][number]; moved: boolean }) {
  const fill = signal.value == null ? 0 : Math.min(1, signal.value / (signal.threshold * 2));
  const shown = row?.now ?? (signal.value == null ? '—' : unit[signal.key](signal.value));
  return (
    <div className="grid gap-1">
      <div className="flex items-baseline justify-between gap-2 text-[12px]">
        <span className="min-w-0 truncate text-foreground/85" title={label}>{label}</span>
        <b className="text-[15px] num" style={signal.hit ? { color: fired } : undefined}>{shown}</b>
      </div>
      <div className="relative h-2 rounded-full bg-muted">
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${fill * 100}%`, background: signal.hit ? fired : '#8b93a7' }} />
        <span className="absolute -inset-y-1 left-1/2 w-0.5 rounded bg-foreground/70" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-[10.5px] text-muted-foreground">
        <span>Signal: {signal.label} at {unit[signal.key](signal.threshold)} · <SignalState hit={signal.hit} /></span>
        {moved && row && <MoveReadings row={row} />}
      </div>
    </div>
  );
}

/**
 * Token Autopsy Trading Structure, read top to bottom: the finding (API text), who made the volume in the trade
 * sample, the pool measures the Zombie Detector reads against their cutoffs, then the other pool measures.
 * Every sentence comes from the API; the bars only place server values and API thresholds on a scale.
 */
export function TradingStructure({ structure, signals = [], sample, sources, moved = true }: {
  structure: StructureRead;
  /** Signals stored at the snapshot: they decided the state. */
  signals?: Signal[];
  /** Signals recounted on the trade sample read now; concentration exists only here. */
  sample?: Signal[];
  sources?: AutopsySources;
  moved?: boolean;
}) {
  // Without a recorded move there is no Before or At move, so only Now is drawn.
  const hasMove = moved && structure.rows.some((row) => row.at != null);
  const bySignal = new Map(signals.map((signal) => [signal.key, signal]));
  const byRow = new Map(structure.rows.map((row) => [row.key, row]));
  const gauges = signalRow.flatMap((entry) => {
    const signal = bySignal.get(entry.signal);
    return signal ? [{ ...entry, signal, row: entry.row ? byRow.get(entry.row) : undefined }] : [];
  });
  const linked = new Set(signalRow.map((entry) => entry.row));
  const rest = structure.rows.filter((row) => !linked.has(row.key));
  const windows = structure.sample.windows;
  const [lead, ...more] = structure.text;
  return (
    <Card id="trading-structure" className="scroll-mt-16">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle><Network className="size-5 text-primary" /> Trading Structure <InfoTip>Pool measures from the CoinGecko snapshots before the last move, at it and now, and the CoinGecko trade sample split at the move and compared when each side holds {methodology.structure.compareMinTrades} trades or more. It describes observed trading: two-sided and repeated one-way trades have several possible causes, and no role is named. A change of {pct(methodology.structure.changeMin, 0)} or more is highlighted. A tick marks each Zombie Detector cutoff.</InfoTip></CardTitle>
        <CardDescription>{hasMove ? 'Who made the volume around the move, and how the measures behind the state moved.' : 'Who makes the volume now, and where the measures behind the state sit against their cutoffs.'}</CardDescription>
      </CardHeader>
      <CardContent className="mt-2 grid gap-3">
        {/* One finding leads; the other generated lines open on request, so the visuals sit under the finding. */}
        {lead && <Finding size="sm">{lead}</Finding>}
        {more.length > 0 && (
          <details className="group -mt-1">
            <summary className="flex cursor-pointer list-none items-center gap-1 text-[11.5px] text-muted-foreground hover:text-foreground"><ChevronDown className="size-3.5 transition-transform group-open:rotate-180" /> {more.length} more {more.length === 1 ? 'reading' : 'readings'} with windows and dates</summary>
            <ul className="mt-1.5 grid list-disc gap-1 pl-5 text-[12px] leading-snug text-foreground/85">{more.map((line) => <li key={line}><Marked text={line} /></li>)}</ul>
          </details>
        )}
        <div className={cn('grid gap-3', windows.length > 0 && gauges.length > 0 && 'lg:grid-cols-2')}>
          {windows.length > 0 && <WhoTraded windows={windows} concentration={sample?.find((signal) => signal.key === 'concentration')} readAt={sources?.readAt} kept={sources?.kept} sides={structure.sample.sides} complete={!!sources?.trades?.complete} />}
          {gauges.length > 0 && (
            <section className="grid content-start gap-3 rounded-xl border bg-background/45 p-3.5">
              <header>
                <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tracking-[.08em] text-muted-foreground uppercase"><Radar className="size-3.5 text-primary" /> Measures behind the state <SourceTag kind="snapshot" at={sources?.snapshotAt} className="tracking-normal normal-case" /></p>
                <p className="mt-0.5 text-[11.5px] text-muted-foreground">Zombie Detector readings stored with the state. The tick is the cutoff.</p>
              </header>
              {gauges.map((gauge) => <SignalGauge key={gauge.signal.key} label={gauge.label} signal={gauge.signal} row={gauge.row} moved={hasMove} />)}
            </section>
          )}
        </div>
        {rest.length > 0 && (
          <div className="grid gap-1.5">
            <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tracking-[.08em] text-muted-foreground uppercase">Other pool measures{hasMove ? ' · at the snapshot, with before → at move' : ' · at the snapshot'} <SourceTag kind="snapshot" at={sources?.snapshotAt} className="tracking-normal normal-case" /></p>
            <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-5">
              {rest.map((row) => (
                <div key={row.key} className={cn('rounded-lg border px-2.5 py-2', hasMove && (row.changed || row.since) && 'border-[#f5c84c]/40')}>
                  <p className="truncate text-[11px] text-muted-foreground" title={row.label}>{row.label}</p>
                  <p className="text-[15px] font-semibold num">{row.now}</p>
                  {hasMove && <p className="text-[10.5px] text-muted-foreground"><MoveReadings row={row} /></p>}
                </div>
              ))}
            </div>
          </div>
        )}
        {structure.note && <p className="text-[11.5px] text-muted-foreground"><Marked text={structure.note} /></p>}
        {structure.pool?.changed && <p className="text-[11.5px] text-[#f5c84c]">Main pool differs between readings: {[structure.pool.before, structure.pool.at, structure.pool.now].map((pool) => (pool ? shortAddress(pool) : '—')).join(' → ')}</p>}
      </CardContent>
    </Card>
  );
}
