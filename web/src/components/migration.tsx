import { ArrowUpRight, GitFork } from 'lucide-react';
import type { AutopsySources, PoolActivity } from '@shared/types';
import { geckoTerminalPool, solscanAccount } from '@shared/links';
import { SolscanText } from '@/components/external';
import { methodology } from '@shared/methodology';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EvidenceTag, Findings, InfoTip, Marked, SourceTag } from '@/components/common';
import { dateTime, pct, shortAddress, signedPct, usd } from '@/lib/format';
import { cn } from '@/lib/utils';

const palette = ['#4fb8ff', '#a78bfa', '#f5c84c', '#27e38a'];
const verdictLabel: Record<PoolActivity['verdict'], string> = {
  moved_out: 'Moved out of the main pool', moved_in: 'Moved into the main pool', faded: 'Faded in every pool',
  held: 'No large shift', single: 'One pool', too_soon: 'Too soon to compare', none: 'No hourly volume',
};

function Bar({ label, total, shares }: { label: string; total: number | null; shares: (number | null)[] }) {
  return (
    <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_5rem] items-center gap-2 text-[12px]">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex h-4 overflow-hidden rounded bg-muted">
        {shares.map((share, index) => <span key={index} style={{ width: `${(share ?? 0) * 100}%`, background: palette[index % palette.length] }} title={share == null ? '' : pct(share)} />)}
      </span>
      <span className="text-right num">{usd(total)}</span>
    </div>
  );
}

/** Token Autopsy: did trading stop, or move to another pool of the token? Every sentence comes from the API. */
export function PoolMigration({ activity, sources }: { activity: PoolActivity; sources: AutopsySources }) {
  const { window: w } = activity;
  const compared = w.hours != null && activity.pools.length > 1;
  const differs = activity.mainChange != null && activity.totalChange != null;
  return (
    <Card id="pool-migration" className="scroll-mt-16">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle><GitFork className="size-5 text-primary" /> Pool Migration <InfoTip>Hourly CoinGecko volume of the main pool and up to {methodology.pools.compare - 1} other pools of the token, summed over equal windows before and after {w.move ? 'the last move' : `the split ${methodology.pools.windowMaxHours}h ago`}. States read the main pool only, so a shift of {pct(methodology.pools.shiftMin, 0)} of the volume into or out of it is named. Reserve across pools is an estimate by reserve.</InfoTip></CardTitle>
        <CardDescription>Did trading stop, or move to another pool?</CardDescription>
      </CardHeader>
      <CardContent className="mt-2 grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn('rounded-md border px-2 py-[2px] text-[12px] font-semibold', activity.verdict.startsWith('moved') ? 'border-[#f5c84c]/50 text-[#f5c84c]' : 'text-foreground/85')}>{verdictLabel[activity.verdict]}</span>
          {w.hours != null && <span className="text-[11.5px] text-muted-foreground num">{w.hours}h before and after {dateTime(w.split)} UTC, read to {dateTime(w.cut)} UTC</span>}
          {!w.archived && <EvidenceTag sources={sources} of="pools" detail="hourly volume" />}
        </div>
        {differs && (
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border bg-background/50 px-3 py-2"><p className="text-[11.5px] text-muted-foreground">Main pool volume</p><p className="text-[20px] font-bold num">{signedPct(activity.mainChange!)}</p></div>
            <div className="rounded-lg border bg-background/50 px-3 py-2"><p className="text-[11.5px] text-muted-foreground">Across {activity.pools.length} pools</p><p className="text-[20px] font-bold num">{signedPct(activity.totalChange!)}</p></div>
          </div>
        )}
        <Findings lines={activity.text} />
        {compared && (
          <div className="grid gap-1.5">
            <Bar label="Before" total={w.totalBefore} shares={activity.pools.map((row) => row.shareBefore)} />
            <Bar label="After" total={w.totalAfter} shares={activity.pools.map((row) => row.shareAfter)} />
          </div>
        )}
        {activity.pools.length > 0 && (
          <ul className="grid gap-1 text-[12px]">
            {activity.pools.map((row, index) => (
              <li key={row.pool} className="flex flex-wrap items-center gap-x-2">
                <span className="size-2.5 rounded-sm" style={{ background: palette[index % palette.length] }} />
                <span className="font-medium">{row.dex}</span>
                {row.main && <span className="rounded border px-1 text-[10.5px] text-muted-foreground">main</span>}
                <SolscanText href={solscanAccount(row.pool)} className="inline-flex items-center font-mono text-[11px] text-muted-foreground hover:text-primary">{shortAddress(row.pool)}<ArrowUpRight className="size-3" /></SolscanText>
                <span className="ml-auto text-muted-foreground num">{row.shareBefore == null ? '—' : pct(row.shareBefore)} → {row.shareAfter == null ? '—' : pct(row.shareAfter)} · reserve {usd(row.reserveUsd)}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** Pool Migration when the comparison does not change how to read the move: one status line. */
export function PoolStatus({ activity, pool }: { activity: PoolActivity; pool: string }) {
  return (
    <div id="pool-migration" className="panel flex scroll-mt-16 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-[12.5px]">
      <span className="flex items-center gap-1.5 font-semibold"><GitFork className="size-4 text-primary" /> Pool Migration</span>
      {activity.window.archived ? <SourceTag kind="snapshot" detail="pools not read" /> : <>
        <span className="rounded-md border px-2 py-[1px] text-[11.5px] text-muted-foreground">{verdictLabel[activity.verdict]}</span>
        {activity.window.hours != null && <span className="text-[11px] text-muted-foreground num">{activity.window.hours}h each side · read to {dateTime(activity.window.cut)} UTC</span>}
      </>}
      <span className="min-w-0 flex-1 text-foreground/85">{activity.text[0] && <Marked text={activity.text[0]} />}</span>
      {geckoTerminalPool(pool) && <a href={geckoTerminalPool(pool)!} target="_blank" rel="noreferrer" className="inline-flex items-center text-[11.5px] text-muted-foreground hover:text-primary">Main pool on GeckoTerminal<ArrowUpRight className="size-3" /></a>}
    </div>
  );
}
