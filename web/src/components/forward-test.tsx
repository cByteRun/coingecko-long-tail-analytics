import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { methodology } from '@shared/methodology';
import type { Pulse, State } from '@shared/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Empty, Findings, InfoTip, stateColor } from '@/components/common';
import { count, dateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

function windowStatus(opens: string) {
  const due = Date.parse(opens);
  const now = Date.now();
  if (now < due) return 'Scheduled';
  return now <= due + methodology.forward.graceHours * 3600000 ? 'Window open' : 'Window missed';
}

/** Forward test: states locked in the repository before their outcome, graded after the horizon. */
export function ForwardTest({ forward }: { forward: Pulse['forward'] }) {
  const [selected, setSelected] = useState('');
  const keyOf = (grade: { lock: string; horizon: number }) => `${grade.lock}|${grade.horizon}`;
  const choices = forward?.results ?? [];
  const grade = choices.find((result) => keyOf(result) === selected) ?? choices.find((result) => result.lock === forward?.lock && result.horizon === forward?.horizon);
  const locked = grade?.rows.reduce((sum, row) => sum + row.locked, 0) ?? 0;
  const read = grade?.rows.reduce((sum, row) => sum + row.read, 0) ?? 0;
  const evidenceRoot = 'https://github.com/cByteRun/coingecko-long-tail-analytics/blob/main';
  return (
    <Card className="h-full">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle><CheckCircle2 className="size-5 text-primary" /> Forward Test <InfoTip>States of one snapshot are written to the repository with a SHA-256 hash before their outcome exists. After 24h and 48h the same pools are read again from CoinGecko. The hypotheses and the fade rule were written before the first lock, and every result is published whatever it shows. Method and p-values are in the validation ledger.</InfoTip></CardTitle>
        <CardDescription>Did the locked readings separate later pool outcomes?</CardDescription>
      </CardHeader>
      <CardContent className="mt-3 flex flex-col gap-3">
        {!forward && <Empty className="h-[160px]">No forward artifacts are available.</Empty>}
        {grade && (
          <div className="rounded-lg border bg-background/50 p-3">
            <label className="block text-xs font-semibold" htmlFor="forward-grade">Graded horizon</label>
            <select id="forward-grade" className="mt-1 w-full rounded-md border bg-background px-2 py-1.5 text-sm"
              value={keyOf(grade)} onChange={(event) => setSelected(event.target.value)}>
              {choices.map((result) => <option key={keyOf(result)} value={keyOf(result)}>{dateTime(result.snapshotAsOf)} UTC · {result.horizon}h · {result.rules}</option>)}
            </select>
            <p className="mt-2 text-xs text-muted-foreground">
              {count(read)} of {count(locked)} re-read · {grade.hours}h elapsed · methodology {grade.methodology}
            </p>
            <div className="mt-2 flex flex-wrap gap-x-3 text-xs text-primary">
              <a className="hover:underline" href={`${evidenceRoot}/validation/forward/locks/${grade.lock}.json`}>Locked snapshot</a>
              <a className="hover:underline" href={`${evidenceRoot}/docs/VALIDATION_FORWARD.md#locks-and-grades`}>Validation ledger</a>
            </div>
          </div>
        )}
        {grade && (
          <div className="grid gap-2 sm:grid-cols-2">
            {[...grade.tests.map((test) => ({ ...test, label: test.state })),
              ...(grade.flowTests ?? []).map((test) => ({ ...test, label: test.level })),
              ...(grade.markerTests ?? [])].map((test) => (
              <div key={test.id} className="rounded-lg border bg-background/50 px-3 py-2">
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="font-semibold">{test.id} · {test.label} vs {test.against}</span>
                  <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', test.supported ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground')}>
                    {test.p == null ? 'No comparison' : test.supported ? 'Supported' : 'Not supported'}
                  </span>
                </div>
                {test.p != null && <p className="text-[11px] text-muted-foreground num">One-sided Fisher p {test.p.toPrecision(3)}</p>}
                {[{ label: test.label, k: test.k, n: test.n }, { label: test.against, k: test.baseK, n: test.baseN }].map((bar) => (
                  <div key={bar.label} className="mt-1.5 flex items-center gap-2 text-[12px]">
                    <span className="w-[72px] text-muted-foreground">{bar.label}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full" style={{ width: `${bar.n ? (bar.k / bar.n) * 100 : 0}%`, background: stateColor[bar.label as State] }} />
                    </span>
                    <span className="w-[72px] text-right num">{count(bar.k)} of {count(bar.n)}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
        {grade && <div className="grid gap-2" aria-label="Forward outcomes by locked state">
          <div className="text-xs font-semibold">Pool outcomes · persisted / faded / unread</div>
          {grade.rows.filter((row) => row.locked > 0).map((row) => {
            const outcomes = [
              { label: 'Persisted', value: row.read - row.faded, color: 'bg-primary' },
              { label: 'Faded', value: row.faded, color: 'bg-outflow' },
              { label: 'Unread', value: row.unread, color: 'bg-muted-foreground' },
            ];
            return <div className="grid grid-cols-[5rem_1fr] items-center gap-2 text-xs" key={row.state}>
              <span>{row.state}</span>
              <div>
                <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">{outcomes.map(({ label, value, color }) =>
                  <span key={label} className={color} style={{ width: `${value / row.locked * 100}%` }} />)}</div>
                <div className="mt-1 text-muted-foreground">{outcomes.map(({ label, value }) => `${count(value)} ${label.toLowerCase()}`).join(' · ')}</div>
              </div>
            </div>;
          })}
        </div>}
        {grade && grade.ageBreakdown?.some((row) => row.locked > 0) && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="pb-2 text-left font-semibold">Outcomes by pool age at lock</caption>
              <thead className="text-muted-foreground">
                <tr><th scope="col">State at lock</th><th scope="col">Under 24h</th><th scope="col">24h or older</th><th scope="col">Age unknown</th></tr>
              </thead>
              <tbody>
                {grade.rows.filter((row) => row.locked > 0).map(({ state }) => (
                  <tr key={state} className="border-t">
                    <th scope="row" className="py-2 pr-2 font-medium">{state}</th>
                    {grade.ageBreakdown.filter((row) => row.state === state).map(({ age, locked, read, faded }) => (
                      <td key={age} className="py-2 pr-2 num">
                        {locked === 0 ? '—' : read === 0 ? 'No re-read' : `${count(faded)} of ${count(read)} faded`}
                        {locked > read && <span className="block text-muted-foreground">{count(locked - read)} unread</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {forward?.pending && (
          <div className="rounded-lg border bg-background/50 px-3 py-2.5">
            <p className="flex flex-wrap items-baseline justify-between gap-2 text-[12.5px]"><span className="font-semibold">Locked before the outcome</span>
              <span className="text-muted-foreground">{dateTime(forward.pending.snapshotAsOf)} UTC · {count(forward.pending.tokens)} states</span></p>
            <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={forward.pending.states.map((item) => `${item.state} ${item.count}`).join(', ')}>
              {forward.pending.states.map((item) => <span key={item.state} style={{ width: `${(item.count / forward.pending!.tokens) * 100}%`, background: stateColor[item.state] }} />)}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px]">
              {forward.pending.states.map((item) => <span key={item.state} className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: stateColor[item.state] }} />{item.state} <b className="num">{count(item.count)}</b></span>)}
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {forward.pending.due.map((hours, index) => (
                <div key={hours} className="rounded-md border border-dashed px-2 py-1.5 text-[11.5px]">
                  <p className="font-semibold">{hours}h grade · {windowStatus(forward.pending!.dueAt[index])}</p>
                  <p className="text-muted-foreground">{dateTime(forward.pending!.dueAt[index])} UTC</p>
                  <p className="text-muted-foreground">Closes {dateTime(new Date(Date.parse(forward.pending!.dueAt[index]) + methodology.forward.graceHours * 3600000).toISOString())} UTC</p>
                </div>
              ))}
            </div>
          </div>
        )}
        {grade && <Findings lines={grade.text} kinds={grade.text.map((_, index) => (index < grade.tests.length ? 'finding' : 'caveat'))} />}
      </CardContent>
    </Card>
  );
}
