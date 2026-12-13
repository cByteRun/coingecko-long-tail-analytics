import { Hourglass } from 'lucide-react';
import { methodology } from '@shared/methodology';
import type { DurabilityLevel, StateDurability } from '@shared/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Finding, InfoTip, Marked, stateColor } from '@/components/common';
import { count, dateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

export const durabilityTone: Record<DurabilityLevel, string> = {
  Settled: '#27e38a', Holding: '#4fb8ff', New: '#f5c84c', Unsettled: '#ff5c7a', Unknown: '#8b93a7',
};

/** Small level chip for Token Screener rows. */
export function DurabilityChip({ level }: { level: DurabilityLevel }) {
  return (
    <span className="inline-flex items-center gap-1 rounded px-1 text-[10.5px] font-medium" title={`State Durability: ${level}`}
      style={{ color: durabilityTone[level], background: `color-mix(in srgb, ${durabilityTone[level]} 14%, transparent)` }}>
      <Hourglass className="size-3" />{level}
    </span>
  );
}

const steps: DurabilityLevel[] = ['New', 'Holding', 'Settled'];

/**
 * Token Autopsy, next to Exit Capacity: how far the current state can be relied on. All text comes from the API;
 * the bar only places the run on the `durability.settledSnapshots` scale.
 */
export function DurabilityCard({ durability }: { durability: StateDurability }) {
  const { level, state, snapshots, hours, recentMoves, move, base, text, since } = durability;
  const target = methodology.durability.settledSnapshots;
  const fill = level === 'Unknown' ? 0 : Math.min(1, snapshots / target);
  const read = base?.read ?? 0;
  return (
    <Card id="state-durability" className="h-full scroll-mt-16">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle>State Durability <InfoTip>How long the current state has held, how often the token moved in the last {methodology.durability.churnHours}h, and how often the same move held at the next snapshot across the stored history. Counts of snapshots and moves, not a probability.</InfoTip></CardTitle>
        <CardDescription>Is the {state} reading a settled state or a fresh move?</CardDescription>
      </CardHeader>
      <CardContent className="mt-1 grid gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-[26px] font-bold leading-none" style={{ color: durabilityTone[level] }}>{level}</span>
          {level !== 'Unknown' && <span className="text-[13px] text-muted-foreground num">{count(snapshots)} later snapshots · {hours ?? '—'}h{since ? ` since ${dateTime(since)}` : ''}</span>}
        </div>
        {level !== 'Unknown' && level !== 'Unsettled' && (
          <div>
            <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${snapshots} of ${target} snapshots toward Settled`}>
              <span style={{ width: `${fill * 100}%`, background: durabilityTone[level] }} />
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
              {steps.map((step) => <span key={step} className={cn(step === level && 'font-semibold text-foreground')}>{step}</span>)}
            </div>
          </div>
        )}
        <div className="grid grid-cols-3 gap-2 text-[12px]">
          <div className="rounded-lg border px-2.5 py-2"><p className="text-muted-foreground">Moves, {methodology.durability.churnHours}h</p><p className={cn('text-[17px] font-semibold num', level === 'Unsettled' && 'text-[#ff5c7a]')}>{count(recentMoves)}</p></div>
          <div className="rounded-lg border px-2.5 py-2"><p className="text-muted-foreground">Last move</p>
            {move ? <p className="flex items-center gap-1 font-semibold"><span className="size-2 rounded-full" style={{ background: stateColor[move.from] }} />{move.from}<span className="text-muted-foreground">→</span><span className="size-2 rounded-full" style={{ background: stateColor[move.to] }} />{move.to}</p> : <p className="font-semibold">None</p>}
            {move && <p className="text-[11px] text-muted-foreground">{{ held: 'held next snapshot', reverted: 'went back', onward: 'moved on', pending: 'not read again yet' }[move.check]}</p>}
          </div>
          <div className="rounded-lg border px-2.5 py-2"><p className="text-muted-foreground">Move type held</p>
            <p className="text-[17px] font-semibold num">{base && read >= methodology.confirmMin ? <>{count(base.held)} <span className="text-[12px] font-normal text-muted-foreground">of {count(read)}</span></> : '—'}</p>
          </div>
        </div>
        {text.length > 0 && <Finding kind={level === 'Settled' ? 'finding' : level === 'Unsettled' ? 'risk' : 'caveat'} size="sm" label="What this means for the state"><Marked text={text.join(' ')} /></Finding>}
      </CardContent>
    </Card>
  );
}
