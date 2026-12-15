import { CheckCircle2, History, ShieldCheck } from 'lucide-react';
import type { Pulse } from '@shared/types';
import { count, dateTime } from '@/lib/format';

/**
 * The first thing on Market Pulse: what the states said before, and what became of it. Every figure is a count from
 * the API (Move Confirmation and Controls); the strip draws no conclusion of its own and links to the cards
 * that explain each one.
 */
export function MemoryStrip({ data }: { data: Pulse }) {
  const confirm = data.confirm;
  const read = confirm ? confirm.held + confirm.reverted + confirm.onward : 0;
  const controls = data.controls;
  if (!read && !controls) return null;

  return (
    <section aria-labelledby="memory-title" className="relative overflow-hidden rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/[0.09] via-card to-card px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="memory-title" className="flex items-center gap-2 text-[15px] font-semibold"><History className="size-5 text-primary" /> Did the signals hold over time?</h2>
        <a href="#outcomes" className="text-xs font-medium text-primary hover:underline">How each check works →</a>
      </div>
      <p className="mt-0.5 text-[12.5px] text-muted-foreground">Check which moves persisted at the next observation and how benchmark pools were classified.</p>

      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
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

        {controls && (
          <Tile icon={<ShieldCheck className="size-4" />} label="Controls read as expected" value={count(controls.passed)} of={count(controls.total)}
            sub={`${dateTime(controls.recordedAt)} UTC · ${controls.methodology}`} />
        )}
      </div>
    </section>
  );
}

function Tile({ icon, label, value, of, sub, children }: {
  icon: React.ReactNode; label: string; value?: string; of?: string; sub?: string; children?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border bg-background/60 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[12px] font-semibold text-foreground/90"><span className="text-primary">{icon}</span>{label}</span>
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
