import { ArrowDownRight, Droplets, Layers, ShieldCheck } from 'lucide-react';
import { methodology } from '@shared/methodology';
import type { AnswerProof, AnswerTone, Autopsy as AutopsyData, LiquidityAnswer } from '@shared/types';
import { InfoTip, Marked } from '@/components/common';
import { count, pct, usd } from '@/lib/format';
import { FlowMeter } from '@/components/liquidity';
import { cn } from '@/lib/utils';

/** Tone of a verdict: how far to rely on the reading, never whether the token is good. Set by the server. */
const toneColor: Record<AnswerTone, string> = { firm: '#27e38a', neutral: '#4fb8ff', watch: '#f5c84c', weak: '#ff5c7a', none: '#8b93a7' };

function Pill({ tone, children }: { tone: AnswerTone; children: string }) {
  return (
    <span className="inline-flex items-center rounded-md px-2.5 py-1 text-[15px] font-bold leading-none"
      style={{ color: toneColor[tone], background: `color-mix(in srgb, ${toneColor[tone]} 14%, transparent)` }}>{children}</span>
  );
}

function Proof({ proof }: { proof: AnswerProof[] }) {
  return (
    <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
      {proof.map((item) => (
        <a key={item.anchor} href={`#${item.anchor}`} className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11.5px] text-muted-foreground hover:border-primary/50 hover:text-foreground">
          {item.label}<ArrowDownRight className="size-3" />
        </a>
      ))}
    </div>
  );
}

/** A 0–100% bar with an optional cutoff tick. */
function Bar({ value, tick, color }: { value: number; tick?: number; color: string }) {
  return (
    <span className="relative flex h-1.5 overflow-hidden rounded-full bg-muted">
      <span style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} />
      {tick != null && <span className="absolute top-0 h-full w-0.5 bg-foreground/70" style={{ left: `${tick * 100}%` }} />}
    </span>
  );
}

/** Third card: does liquidity back the state? Flow, the reserve against 24h volume and the busiest wallets' sides. */
function LiquidityCard({ answer }: { answer: LiquidityAnswer }) {
  const f = answer.figures;
  const max = Math.max(f.reserveBefore ?? 0, f.reserveNow ?? 0, 1);
  const turnoverCut = methodology.signals.turnover;
  const sides = f.buyers != null && f.sellers != null && f.buyers + f.sellers > 0 ? f.buyers / (f.buyers + f.sellers) : null;
  return (
    <div id="liquidity-answer" className="flex scroll-mt-16 flex-col gap-2.5 rounded-xl border px-4 py-3">
      <p className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground"><Droplets className="size-4" />Does liquidity back it?
        <InfoTip>From Liquidity Flow (the main-pool reserve against its reading {methodology.liquidityFlow.hours}h earlier), the reserve against 24h volume, and the busiest wallets of the trade window. Where USD entered or left, not why; no state rule reads it.</InfoTip></p>
      <div><Pill tone={answer.tone}>{answer.verdict}</Pill></div>
      {answer.text && <p className="text-[13.5px] leading-relaxed"><Marked text={answer.text} /></p>}
      {f.reserveNow != null && (
        <div className="grid grid-cols-[2.6rem_1fr_auto] items-center gap-x-2 gap-y-1 text-[11px] num">
          <span className="text-muted-foreground">Then</span><span className="h-1.5 rounded-full bg-white/20" style={{ width: `${Math.max(3, ((f.reserveBefore ?? 0) / max) * 100)}%` }} /><span>{usd(f.reserveBefore)}</span>
          <span className="text-muted-foreground">Now</span><span className="h-1.5 rounded-full" style={{ width: `${Math.max(3, (f.reserveNow / max) * 100)}%`, background: toneColor[answer.tone] }} /><span>{usd(f.reserveNow)}</span>
        </div>
      )}
      {f.change != null && <FlowMeter change={f.change} />}
      {f.turnover != null && (
        <div className="grid gap-1">
          <div className="flex justify-between text-[11px] text-muted-foreground"><span>24h volume ÷ reserve</span><span className="num"><span className="text-foreground">{f.turnover.toFixed(1)}×</span> / signal at {turnoverCut}×</span></div>
          <Bar value={Math.min(1, f.turnover / (turnoverCut * 2))} tick={0.5} color={f.turnover >= turnoverCut ? '#ff5c7a' : '#4fb8ff'} />
        </div>
      )}
      {sides != null && (
        <div className="grid gap-1">
          <div className="flex justify-between text-[11px] text-muted-foreground num"><span>{count(f.buyers)} buyers</span><span>{count(f.sellers)} sellers · 24h</span></div>
          <span className="flex h-1.5 overflow-hidden rounded-full bg-outflow/60"><span className="bg-inflow" style={{ width: `${sides * 100}%` }} /></span>
        </div>
      )}
      {answer.wallets && <p className="text-[12px] text-muted-foreground"><Marked text={answer.wallets} /></p>}
      {answer.position && <p className="text-[12px] text-muted-foreground"><Marked text={answer.position} /></p>}
      <Proof proof={answer.proof} />
    </div>
  );
}

/**
 * The answer cards at the top of Token Autopsy: does the state hold, what is it made of, and does liquidity back it. Every verdict and
 * sentence comes from the API (`answer`); the bars only place API figures on their scales.
 */
export function AnswerCards({ data }: { data: AutopsyData }) {
  const { answer, token, sample } = data;
  const { hold, basis } = answer;
  const d = methodology.durability;
  const run = hold.run;
  const toward = run ? Math.min(1, run.snapshots / d.settledSnapshots, (run.hours ?? 0) / d.settledHours) : 0;
  const gauge = hold.gauge;
  const room = gauge?.room == null ? null : Math.max(-1, Math.min(1, gauge.room));
  const fired = token.signals.filter((signal) => signal.hit).length;
  return (
    <section aria-labelledby="answer-title" className="signal-enter panel-glow grid gap-3 px-5 py-4">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h2 id="answer-title" className="text-[17px] font-semibold leading-snug"><Marked text={answer.headline} /></h2>
        {hold.change && <p className="text-[13.5px] text-foreground/80"><Marked text={hold.change} /></p>}
      </div>
      <div className={cn('grid gap-3 lg:grid-cols-2', answer.liquidity && 'xl:grid-cols-3')}>
        <div className="flex flex-col gap-2.5 rounded-xl border px-4 py-3">
          <p className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground"><ShieldCheck className="size-4" />Does the state hold?
            <InfoTip>From State Durability and the distance to the nearest rule. Counts of snapshots and moves, not a probability.</InfoTip></p>
          <div><Pill tone={hold.tone}>{hold.verdict}</Pill></div>
          {hold.text && <p className="text-[13.5px] leading-relaxed"><Marked text={hold.text} /></p>}
          {run && hold.verdict !== 'Flipping' && (
            <div className="grid gap-1">
              <div className="flex justify-between text-[11px] text-muted-foreground"><span>Run toward Settled</span>
                <span className="num">{count(run.snapshots)}{run.taken != null && run.taken > run.snapshots ? ` of ${count(run.taken)}` : ''} snapshots · {run.hours ?? '—'}h / {d.settledSnapshots} · {d.settledHours}h</span></div>
              <Bar value={toward} color={toneColor[hold.tone]} />
            </div>
          )}
          {token.state === 'Zombie' ? (
            <div className="grid gap-1">
              <div className="flex justify-between text-[11px] text-muted-foreground"><span>Zombie signals, stored{sample ? ' · sample' : ''}</span>
                <span className="num">{fired}{sample ? ` · ${sample.score}` : ''} of {methodology.signalCount}, Zombie at {methodology.zombieScore}</span></div>
              <span className="flex gap-1">{token.signals.map((signal) => <span key={signal.key} title={signal.label} className={cn('h-1.5 flex-1 rounded-full', signal.hit ? 'bg-zombie' : 'bg-muted')} />)}</span>
            </div>
          ) : gauge && (
            <div className="grid gap-1">
              <div className="flex justify-between gap-2 text-[11px] text-muted-foreground"><span className="truncate" title={gauge.label}>Nearest rule: {gauge.label}</span>
                <span className="shrink-0 num"><span className="text-foreground">{gauge.value}</span> / {gauge.cutoff}</span></div>
              {room != null && <Bar value={Math.abs(room)} color={gauge.past || room < 0 ? '#ff5c7a' : '#f5c84c'} />}
            </div>
          )}
          {hold.often.map((line) => <p key={line} className="text-[12px] text-muted-foreground"><Marked text={line} /></p>)}
          <Proof proof={hold.proof} />
        </div>
        <div className="flex flex-col gap-2.5 rounded-xl border px-4 py-3">
          <p className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground"><Layers className="size-4" />What is the state made of?
            <InfoTip>From Zombie signals, the trade sample, Pool Migration, the reserve and the Golden checks. Observed trading, not intent.</InfoTip></p>
          <div><Pill tone={basis.tone}>{basis.verdict}</Pill></div>
          {basis.text && <p className="text-[13.5px] leading-relaxed"><Marked text={basis.text} /></p>}
          {basis.volume && basis.volume.trades > 0 && (
            <div className="grid gap-1.5">
              <div className="flex justify-between text-[11px] text-muted-foreground"><span>Five busiest wallets, share of volume</span>
                <span className="num">{basis.volume.top5Share == null ? '—' : pct(basis.volume.top5Share)} · {count(basis.volume.trades)} trades</span></div>
              <Bar value={basis.volume.top5Share ?? 0} tick={methodology.signals.concentration} color="#f5c84c" />
              <div className="flex justify-between text-[11px] text-muted-foreground"><span>Wallets that bought and sold, share of volume</span>
                <span className="num">{basis.volume.twoSidedShare == null ? '—' : pct(basis.volume.twoSidedShare)}</span></div>
              <Bar value={basis.volume.twoSidedShare ?? 0} color="#4fb8ff" />
            </div>
          )}
          {basis.position && !answer.liquidity?.position && <p className="text-[12px] text-muted-foreground"><Marked text={basis.position} /></p>}
          <Proof proof={basis.proof} />
        </div>
        {answer.liquidity && <LiquidityCard answer={answer.liquidity} />}
      </div>
    </section>
  );
}
