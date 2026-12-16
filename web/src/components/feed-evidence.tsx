import { ArrowUpRight, BarChart3, Droplets, Users } from 'lucide-react';
import { Link } from 'react-router';
import type { FeedMoveEvidence } from '@shared/types';
import { Marked } from '@/components/common';
import { count, dateTime, pct, usd } from '@/lib/format';

const measure = {
  reserve: { label: 'Pool reserve', icon: Droplets, format: usd },
  wallets: { label: 'Trading wallets · 24h', icon: Users, format: count },
  turnover: { label: '24h volume ÷ reserve', icon: BarChart3, format: (value: number | null) => value == null ? '—' : `${value.toFixed(1)}×` },
};

export function FeedMoveMeasures({ evidence, at }: { evidence: FeedMoveEvidence; at: string }) {
  const { measures, comparison, beforeAt, largeEntries } = evidence;
  return (
    <div className="grid gap-2 rounded-lg border border-white/10 bg-background/60 p-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h4 className="text-xs font-semibold">At the move</h4>
        <span className="text-[11px] text-muted-foreground num">{dateTime(at)} UTC</span>
      </div>
      {comparison === 'pool-changed' && <p className="text-xs text-muted-foreground">Main pool changed between snapshots.</p>}
      {comparison === 'unavailable' && <p className="text-xs text-muted-foreground">Earlier same-pool readings unavailable.</p>}
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-2 gap-y-1.5 text-xs">
        <span />
        <span className="text-right text-[11px] text-muted-foreground">Before</span>
        <span className="text-right text-[11px] text-muted-foreground">At move</span>
        {measures.filter(({ at, before }) => at != null || before != null).map(({ key, at, before }) => {
          const { label, icon: Icon, format } = measure[key];
          const max = Math.max(at ?? 0, before ?? 0);
          return (
            <div key={key} className="contents">
              <span className="flex items-center gap-1.5 text-muted-foreground"><Icon aria-hidden="true" className="size-3.5 shrink-0" />{label}</span>
              <span className="text-right text-muted-foreground num">{format(before)}</span>
              <strong className="text-right font-semibold num">{format(at)}</strong>
              {before != null && at != null && max > 0 && (
                <div aria-hidden="true" className="col-span-full grid gap-0.5">
                  <span className="h-0.5 rounded-full bg-muted-foreground/35" style={{ width: pct(before / max, 2) }} />
                  <span className="h-1 rounded-full bg-[var(--feed-state)]/75" style={{ width: pct(at / max, 2) }} />
                </div>
              )}
            </div>
          );
        })}
      </div>
      {comparison === 'same-pool' && beforeAt && <p className="text-[11px] text-muted-foreground num">Previous pool snapshot · {dateTime(beforeAt)} UTC</p>}
      {largeEntries && <div className="grid gap-0.5 border-t pt-2">
        <p className="text-xs font-semibold text-golden">Large entries still holding · {count(largeEntries.held)} of {count(largeEntries.of)}</p>
        <p className="text-[11px] text-muted-foreground">Stored Golden setup {dateTime(largeEntries.setupAt)} UTC · checked through {dateTime(largeEntries.through)} UTC</p>
      </div>}
    </div>
  );
}

export function FeedMoveDetector({ signals, href }: { signals: FeedMoveEvidence['signals']; href: string }) {
  const readable = signals.filter(({ value }) => value != null);
  if (!readable.length) return null;
  return (
    <details className="rounded-lg border bg-background/40 px-2.5">
      <summary className="cursor-pointer py-2 text-xs font-semibold">
        Zombie Detector · {count(readable.filter(({ hit }) => hit).length)} of {count(readable.length)} checks fired
      </summary>
      <p className="border-t pt-2 text-[11px] text-muted-foreground">Stored heuristic checks · the tick marks the cutoff. Manipulation is unproven.</p>
      <ul className="mt-2 grid gap-2 text-xs">
        {readable.map(({ key, hit, label, evidence, value, threshold }) => {
          const maximum = Math.max(value ?? 0, threshold);
          return (
            <li key={key} className="grid gap-1">
              <span className="flex flex-wrap justify-between gap-x-2 font-medium">{label}<span className={hit ? 'text-zombie' : 'text-muted-foreground'}>{hit ? 'Fired' : 'Did not fire'}</span></span>
              {maximum > 0 && <span aria-hidden="true" className="relative block h-1.5 rounded-full bg-muted">
                <span className={`block h-full rounded-full ${hit ? 'bg-zombie/80' : 'bg-muted-foreground/55'}`} style={{ width: pct((value ?? 0) / maximum, 2) }} />
                <span className="absolute -inset-y-0.5 w-px bg-foreground" style={{ left: `min(${pct(threshold / maximum, 2)}, calc(100% - 1px))` }} />
              </span>}
              <span className="text-muted-foreground"><Marked text={evidence} /></span>
            </li>
          );
        })}
      </ul>
      <Link to={href} className="inline-flex min-h-10 items-center gap-1 text-xs text-primary hover:underline">Open rule audit <ArrowUpRight aria-hidden="true" className="size-3" /></Link>
    </details>
  );
}
