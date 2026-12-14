import { Crown, Droplets, ShieldCheck, Skull } from 'lucide-react';
import type { FlowTrack } from '@shared/types';
import { methodology } from '@shared/methodology';
import { Marked } from '@/components/common';
import { FlowTrackBars } from '@/components/liquidity';
import { count, dateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

const groupIcon = { Golden: Crown, 'Liquidity Flow': Droplets, 'Exit Capacity': ShieldCheck } as const;
const groupTone = { Golden: 'text-golden', 'Liquidity Flow': 'text-inflow', 'Exit Capacity': 'text-alive' } as const;

/**
 * Survival Study: which markers came before a token faded. Each bar is the share of tokens read again that faded
 * (Declining, Zombie or Dormant) between the earlier snapshot and now; counts and sentences come from the API.
 */
export function MarkerSurvival({ track, className }: { track: FlowTrack | null; className?: string }) {
  const groups = (['Golden', 'Liquidity Flow', 'Exit Capacity'] as const).map((group) => ({ group, rows: track?.markers.filter((marker) => marker.group === group) ?? [] }));
  return (
    <section id="markers" aria-labelledby="markers-title" className={cn('panel-glow scroll-mt-16 px-5 py-4', className)}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[12px] font-semibold text-zombie"><Skull className="size-4" /> Signals before fading</p>
          <h2 id="markers-title" className="mt-1 text-[20px] leading-tight font-semibold">Which signals came before a token faded?</h2>
          <p className="mt-1 max-w-[80ch] text-[12.5px] text-muted-foreground">Every classified token of the snapshot about {methodology.liquidityFlow.outcomeHours}h ago, grouped by what it showed then, and its state now. Faded is Declining, Zombie or Dormant now; unread is missing or Unknown now.</p>
        </div>
        {track && <span className="rounded-md border px-2 py-0.5 text-[12px] text-foreground/85 num">{dateTime(track.at)} → {dateTime(track.outcomeAt)} UTC</span>}
      </div>
      {!track ? <p className="mt-3 text-[13px] text-muted-foreground">Not enough snapshot history yet: this needs a snapshot about {methodology.liquidityFlow.outcomeHours}h old with a reading {methodology.liquidityFlow.hours}h before it.</p> : <>
        <ul className="mt-3 space-y-1 text-[13.5px] leading-relaxed">{track.text.slice(-2).map((line) => <li key={line}><Marked text={line} /></li>)}</ul>
        <div className="mt-4 grid gap-3 lg:grid-cols-3">
          {groups.map(({ group, rows }) => {
            const Icon = groupIcon[group];
            return (
              <div key={group} className="min-w-0 rounded-lg border bg-background/45 p-3">
                <p className={cn('mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold', groupTone[group])}><Icon className="size-4" />{group}</p>
                <ul className="space-y-2">{rows.map((row) => {
                  const read = row.active + row.faded;
                  return (
                    <li key={row.key} className="text-[11.5px]">
                      <span className="flex items-baseline justify-between gap-2"><span className="font-medium">{row.label}</span>
                        <span className="text-muted-foreground num">{read ? <><b className="text-foreground">{count(row.faded)} of {count(read)}</b> faded</> : 'none read'}{row.unread ? ` · ${count(row.unread)} unread` : ''}</span></span>
                      <span className="mt-1 flex h-2 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden>
                        {read > 0 && <><span className="bg-alive" style={{ width: `${(row.active / read) * 100}%` }} /><span className="bg-zombie" style={{ width: `${(row.faded / read) * 100}%` }} /></>}
                      </span>
                    </li>
                  );
                })}</ul>
              </div>
            );
          })}
        </div>
        <details className="group mt-3">
          <summary className="cursor-pointer text-[12px] text-muted-foreground hover:text-foreground">Liquidity Flow by state now</summary>
          <FlowTrackBars track={track} className="mt-2 max-w-[640px]" />
        </details>
        <p className="mt-3 flex flex-wrap gap-x-4 text-[11px] text-muted-foreground"><span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-alive" />Active now (Golden, Alive, Reviving)</span><span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-zombie" />Faded now</span><span>One snapshot pair: counts, not a calibrated rate.</span></p>
      </>}
    </section>
  );
}
