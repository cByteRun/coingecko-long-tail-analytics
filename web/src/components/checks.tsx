import { CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import type { MoveConfirmation, Pulse } from '@shared/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Empty, Findings, InfoTip, stateColor } from '@/components/common';
import { count, dateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

const parts = [
  { key: 'held', label: 'Held', tone: '#27e38a' },
  { key: 'onward', label: 'Moved on', tone: '#8b93a7' },
  { key: 'reverted', label: 'Went back', tone: '#ff5c7a' },
] as const;

/** One stacked bar per move type: of the moves read again at the next snapshot, how many held, moved on or went back. */
export function ConfirmBars({ confirm, limit = 6 }: { confirm: MoveConfirmation; limit?: number }) {
  const rows = confirm.byMove.filter((row) => row.held + row.reverted + row.onward > 0).slice(0, limit);
  return (
    <div className="grid gap-1.5">
      {rows.map((row) => {
        const read = row.held + row.reverted + row.onward;
        return (
          <div key={`${row.from}-${row.to}`} className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_4.5rem] items-center gap-2 text-[12px]">
            <span className="flex min-w-0 items-center gap-1 truncate">
              <span className="size-2 shrink-0 rounded-full" style={{ background: stateColor[row.from] }} />{row.from}
              <span className="text-muted-foreground">→</span>
              <span className="size-2 shrink-0 rounded-full" style={{ background: stateColor[row.to] }} />{row.to}
            </span>
            <span className="flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${row.held} held, ${row.onward} moved on, ${row.reverted} went back of ${read}`}>
              {parts.map((part) => <span key={part.key} style={{ width: `${(row[part.key] / read) * 100}%`, background: part.tone }} />)}
            </span>
            <span className="text-right num"><b>{count(row.held)}</b> of {count(read)}</span>
          </div>
        );
      })}
      <div className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-muted-foreground">
        {parts.map((part) => <span key={part.key} className="flex items-center gap-1"><span className="size-2 rounded-sm" style={{ background: part.tone }} />{part.label}</span>)}
      </div>
    </div>
  );
}

/** Move confirmation: did each recorded move survive the token's next snapshot? */
export function MoveConfirmCard({ confirm, action }: { confirm: MoveConfirmation | null; action?: React.ReactNode }) {
  const read = confirm ? confirm.held + confirm.reverted + confirm.onward : 0;
  return (
    <Card id="move-confirmation" className="h-full scroll-mt-20">
      <CardHeader className="gap-2">
        <div>
        <CardTitle><CheckCircle2 className="size-5 text-primary" /> Move Confirmation <InfoTip>Each recorded move between classified states is read against the token’s next snapshot. Held: the new state is still there. Moved on: a third state. Went back: the state the move left. Moves without a later snapshot are counted apart. This checks that a move is not snapshot noise; it does not say the state was right.</InfoTip></CardTitle>
        <CardDescription>Is each move still there one snapshot later?</CardDescription>
        </div>
        {action}
      </CardHeader>
      <CardContent className="mt-3 flex flex-col gap-3">
        {!confirm || !read ? <Empty className="h-[140px]">No move in this window has been read again yet.</Empty> : (
          <>
            <div className="flex items-baseline gap-2">
              <span className="text-[30px] leading-none font-bold num text-primary">{count(confirm.held)}</span>
              <span className="text-[13px] text-muted-foreground">of {count(read)} moves held at the next snapshot</span>
            </div>
            <ConfirmBars confirm={confirm} />
          </>
        )}
        {confirm && <Findings lines={confirm.text} kinds={confirm.text.map((line, index) => (index === 0 ? 'finding' : index === 1 && !line.includes('no later') ? 'finding' : 'caveat'))} />}
      </CardContent>
    </Card>
  );
}

/** Controls C1: deep markets with the expected reading written before scoring. */
export function ControlsCard({ controls }: { controls: Pulse['controls'] }) {
  return (
    <Card className="h-full">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle><ShieldCheck className="size-5 text-primary" /> Controls <InfoTip>Established Solana markets whose expected reading (Alive, and a reference position at Exit Capacity High) was written and hashed in the repository before any of them was scored. A control that raises an alarm would show a false positive. Misses stay published.</InfoTip></CardTitle>
        <CardDescription>Do the rules stay quiet on markets that are known to be healthy?</CardDescription>
      </CardHeader>
      <CardContent className="mt-3 flex flex-col gap-3">
        {!controls ? <Empty className="h-[140px]">No control has been scored yet.</Empty> : (
          <>
            <div className="flex items-baseline gap-2">
              <span className="text-[30px] leading-none font-bold num text-primary">{count(controls.passed)}</span>
              <span className="text-[13px] text-muted-foreground">of {count(controls.total)} read as expected · {dateTime(controls.recordedAt)} UTC · {controls.methodology}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {controls.results.map((result) => (
                <div key={result.mint} className={cn('flex items-center justify-between gap-1 rounded-md border px-2 py-1.5 text-[12px]', result.pass ? 'border-primary/30 bg-primary/5' : 'border-zombie/40 bg-zombie/10')}>
                  <span className="min-w-0 truncate font-semibold">{result.symbol}</span>
                  <span className="flex items-center gap-1 text-[11px]" style={{ color: stateColor[result.state] }}>
                    {result.state}{result.pass ? <CheckCircle2 className="size-3.5 text-primary" /> : <XCircle className="size-3.5 text-zombie" />}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
        {controls && <Findings lines={controls.text} kinds={controls.text.map((_, index) => (index < controls.text.length - controls.results.filter((result) => !result.pass).length ? 'finding' : 'caveat'))} />}
      </CardContent>
    </Card>
  );
}
