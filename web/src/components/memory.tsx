import { CheckCircle2, Clock3, History, Lock, ShieldCheck } from 'lucide-react';
import type { FlowLevel, Pulse } from '@shared/types';
import { stateColor } from '@/components/common';
import { flowColor } from '@/components/liquidity';
import { count, dateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * The first thing on Market Pulse: what the states said before, and what became of it. Every figure is a count from
 * the API (Move Confirmation, Controls, Forward Test); the strip draws no conclusion of its own and links to the cards
 * that explain each one.
 */
export function MemoryStrip({ data }: { data: Pulse }) {
  const confirm = data.confirm;
  const read = confirm ? confirm.held + confirm.reverted + confirm.onward : 0;
  const forward = data.forward;
  const tests = forward?.tests ?? [];
  const controls = data.controls;
  if (!read && !forward && !controls) return null;

  return (
    <section aria-labelledby="memory-title" className="relative overflow-hidden rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/[0.09] via-card to-card px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="memory-title" className="flex items-center gap-2 text-[15px] font-semibold"><History className="size-5 text-primary" /> Did the signals hold over time?</h2>
        <a href="#outcomes" className="text-xs font-medium text-primary hover:underline">How each check works →</a>
      </div>
      <p className="mt-0.5 text-[12.5px] text-muted-foreground">Each snapshot is kept. A state is read again at the next snapshot, and a locked set is graded a day later.</p>

      <div className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        <Tile icon={<CheckCircle2 className="size-4" />} label="Held at next snapshot" sub={confirm ? `moves since ${dateTime(confirm.since)} UTC` : undefined}
          value={read ? count(confirm!.held) : '—'} of={read ? count(read) : undefined}>
          {read > 0 && (
            <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`Held ${confirm!.held}, went back ${confirm!.reverted}, moved on ${confirm!.onward}`}>
              <span style={{ width: `${(confirm!.held / read) * 100}%` }} className="bg-primary" />
              <span style={{ width: `${(confirm!.onward / read) * 100}%` }} className="bg-muted-foreground/50" />
              <span style={{ width: `${(confirm!.reverted / read) * 100}%` }} className="bg-zombie" />
            </div>
          )}
          {read > 0 && <p className="mt-1 text-[11px] text-muted-foreground">went back <b className="num">{count(confirm!.reverted)}</b> · moved on <b className="num">{count(confirm!.onward)}</b>{confirm!.pending ? <> · waiting <b className="num">{count(confirm!.pending)}</b></> : null}</p>}
        </Tile>

        {tests.length > 0 ? tests.map((test) => (
          <Tile key={test.id} icon={<Lock className="size-4" />} label={`Forward ${test.id} · ${forward!.horizon}h`} badge={test.n ? (test.supported ? 'Supported' : 'Not supported') : 'No sample'} supported={test.supported}
            sub={`locked ${dateTime(forward!.snapshotAsOf)} UTC · faded`}>
            {[{ label: test.state, k: test.k, n: test.n }, { label: test.against, k: test.baseK, n: test.baseN }].map((bar) => (
              <div key={bar.label} className="mt-1.5 flex items-center gap-2 text-[11.5px]">
                <span className="w-[64px] text-muted-foreground">{bar.label}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full" style={{ width: `${bar.n ? (bar.k / bar.n) * 100 : 0}%`, background: stateColor[bar.label as keyof typeof stateColor] }} />
                </span>
                <span className="w-[64px] text-right num">{count(bar.k)} of {count(bar.n)}</span>
              </div>
            ))}
          </Tile>
        )) : null}
        {(forward?.flowTests ?? []).map((test) => (
          <Tile key={test.id} icon={<Lock className="size-4" />} label={`Forward ${test.id} · Liquidity · ${forward!.horizon}h`} badge={test.n ? (test.supported ? 'Supported' : 'Not supported') : 'No sample'} supported={test.supported}
            sub={`locked ${dateTime(forward!.snapshotAsOf)} UTC · faded`}>
            {[{ label: test.level, k: test.k, n: test.n }, { label: test.against, k: test.baseK, n: test.baseN }].map((bar) => (
              <div key={bar.label} className="mt-1.5 flex items-center gap-2 text-[11.5px]">
                <span className="w-[64px] text-muted-foreground">{bar.label}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full" style={{ width: `${bar.n ? (bar.k / bar.n) * 100 : 0}%`, background: flowColor[bar.label as FlowLevel] }} />
                </span>
                <span className="w-[64px] text-right num">{count(bar.k)} of {count(bar.n)}</span>
              </div>
            ))}
          </Tile>
        ))}
        {(forward?.markerTests ?? []).map((test) => (
          <Tile key={test.id} icon={<Lock className="size-4" />} label={`Forward ${test.id} · ${forward!.horizon}h`} badge={test.n && test.baseN ? (test.supported ? 'Supported' : 'Not supported') : 'No sample'} supported={test.supported}
            sub={`locked ${dateTime(forward!.snapshotAsOf)} UTC · faded`}>
            {[{ label: test.label, k: test.k, n: test.n }, { label: test.against, k: test.baseK, n: test.baseN }].map((bar, index) => (
              <div key={bar.label} className="mt-1.5 flex items-center gap-2 text-[11.5px]">
                <span className="w-[64px] truncate text-muted-foreground" title={bar.label}>{bar.label}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full" style={{ width: `${bar.n ? (bar.k / bar.n) * 100 : 0}%`, background: index ? '#7c7f92' : 'var(--outflow)' }} />
                </span>
                <span className="w-[64px] text-right num">{count(bar.k)} of {count(bar.n)}</span>
              </div>
            ))}
          </Tile>
        ))}
        {!tests.length && forward?.pending ? (
          <Tile icon={<Clock3 className="size-4" />} label="Forward test" value={count(forward.pending.tokens)} sub={`states locked ${dateTime(forward.pending.snapshotAsOf)} UTC`}>
            <p className="mt-1.5 text-[11px] text-muted-foreground">grades due {forward.pending.dueAt.map((at) => `${dateTime(at)} UTC`).join(' · ')}</p>
            {forward.pending.flows && (
              <p className="mt-1 flex flex-wrap gap-1 text-[10.5px]">
                {(['Inflow', 'Steady', 'Outflow'] as const).map((level) => (
                  <span key={level} className="rounded-full border px-1.5 py-0.5 num" style={{ color: flowColor[level], borderColor: `color-mix(in oklab, ${flowColor[level]} 40%, transparent)` }}>
                    {level} {count(forward.pending!.flows![level] ?? 0)}
                  </span>
                ))}
              </p>
            )}
          </Tile>
        ) : null}

        {controls && (
          <Tile icon={<ShieldCheck className="size-4" />} label="Controls read as expected" value={count(controls.passed)} of={count(controls.total)}
            sub={`${dateTime(controls.recordedAt)} UTC · ${controls.methodology}`} />
        )}
      </div>
    </section>
  );
}

function Tile({ icon, label, value, of, sub, badge, supported, children }: {
  icon: React.ReactNode; label: string; value?: string; of?: string; sub?: string; badge?: string; supported?: boolean; children?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border bg-background/60 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[12px] font-semibold text-foreground/90"><span className="text-primary">{icon}</span>{label}</span>
        {badge && <span className={cn('rounded-full px-2 py-0.5 text-[10.5px] font-semibold', supported ? 'bg-primary/15 text-primary' : 'bg-zombie/15 text-zombie')}>{badge}</span>}
      </div>
      {value && (
        <p className="mt-1 flex items-baseline gap-1.5">
          <span className="text-[28px] leading-none font-bold num text-primary">{value}</span>
          {of && <span className="text-[13px] text-muted-foreground">of {of}</span>}
        </p>
      )}
      {sub && <p className="mt-0.5 text-[11px] text-muted-foreground">{sub}</p>}
      {children}
    </div>
  );
}
