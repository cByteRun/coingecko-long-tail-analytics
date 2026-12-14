import { Check, Clock, Crown, Minus, X } from 'lucide-react';
import type { GoldenStage } from '@shared/types';
import { solscanAccount } from '@shared/links';
import { SolscanText } from '@/components/external';
import { methodology } from '@shared/methodology';
import { InfoTip, Marked } from '@/components/common';
import { LensChecks } from '@/components/watch';
import { count, dateTime, pct, shortAddress, signedPct, usd } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Labels and tones of the Golden stages. Interface copy: the stage itself comes from the API. */
export const stageMeta: Record<GoldenStage['stage'], { label: string; short: string; tone: string }> = {
  confirmed: { label: 'Golden · held at T+1', short: 'Golden', tone: 'border-golden/60 bg-golden/15 text-golden' },
  setup: { label: 'Golden setup · T+1 pending', short: 'Setup', tone: 'border-golden/45 border-dashed bg-golden/[0.06] text-golden' },
  lost: { label: 'Golden did not hold', short: 'Not held', tone: 'border-zombie/45 bg-zombie/10 text-zombie' },
  candidate: { label: 'Golden candidate', short: 'Candidate', tone: 'border-border bg-background/60 text-muted-foreground' },
};

export function GoldenStageChip({ golden, className }: { golden: GoldenStage; className?: string }) {
  const meta = stageMeta[golden.stage];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md border px-1.5 py-[1px] text-[10.5px] font-semibold leading-4 whitespace-nowrap', meta.tone, className)}
      title={`${meta.label}: ${golden.met} of ${golden.of} checks`}>
      {golden.stage === 'setup' ? <Clock className="size-3" /> : <Crown className="size-3" />}
      {golden.stage === 'candidate' ? `${golden.met}/${golden.of}` : meta.short}
    </span>
  );
}

/** Six segments, one per Golden check: met, not met or not read. */
export function GoldenMeter({ golden, className }: { golden: GoldenStage; className?: string }) {
  return (
    <span className={cn('flex gap-[2px]', className)} role="img" aria-label={`${golden.met} of ${golden.of} Golden checks met`}>
      {golden.checks.map((check) => (
        <span key={check.key} title={check.text} className={cn('h-1.5 flex-1 rounded-[1px]', check.met ? 'bg-golden' : check.missing ? 'bg-white/10' : 'bg-zombie/60')} />
      ))}
    </span>
  );
}

/** One step of the two-step rule: done, waiting or failed. */
function Step({ n, title, status, detail }: { n: number; title: string; status: 'done' | 'wait' | 'fail' | 'none'; detail: string }) {
  const Icon = status === 'done' ? Check : status === 'fail' ? X : status === 'wait' ? Clock : Minus;
  return (
    <li className={cn('flex min-w-0 flex-1 items-start gap-2 rounded-lg border px-2.5 py-2',
      status === 'done' ? 'border-golden/45 bg-golden/[0.07]' : status === 'fail' ? 'border-zombie/40 bg-zombie/[0.06]' : 'border-border bg-background/40')}>
      <span className={cn('grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold',
        status === 'done' ? 'bg-golden text-black' : status === 'fail' ? 'bg-zombie text-black' : 'bg-white/10 text-muted-foreground')}>
        {status === 'none' ? n : <Icon className="size-3" />}
      </span>
      <span className="min-w-0"><span className="block text-[12px] font-semibold">{title}</span><span className="block text-[11px] text-muted-foreground">{detail}</span></span>
    </li>
  );
}

/**
 * Golden as two steps: the setup (six checks on one snapshot) and the confirmation at the next snapshot. Every sentence
 * comes from the API; step labels and the definition in the tip are interface copy from shared/methodology.ts.
 */
export function GoldenLadder({ golden, compact = false, className }: { golden: GoldenStage; compact?: boolean; className?: string }) {
  const g = methodology.golden;
  const setup = golden.stage === 'candidate' ? (golden.met === golden.of ? 'done' : 'fail') : golden.setupAt ? 'done' : 'none';
  const hold = golden.stage === 'confirmed' ? 'done' : golden.stage === 'lost' ? 'fail' : golden.stage === 'setup' ? 'wait' : 'none';
  return (
    <section aria-label="Golden setup and confirmation" className={cn('rounded-lg border p-3', golden.stage === 'confirmed' ? 'border-golden/45 bg-golden/[0.035]' : 'bg-background/40', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold"><Crown className="size-4 text-golden" /> {stageMeta[golden.stage].label}
          <InfoTip>Golden takes two snapshots. Setup: no Zombie signal, a reserve of at least {usd(g.minReserve)}, wallets that traded one way bought at least {pct(g.flowEdge, 0)} more than they sold in 1h and {g.flowHours}h, fewer than {pct(g.maxTwoWay, 0)} of wallets traded both ways, {g.minEntries}+ wallets that bought at least {pct(g.entryShare, 1)} of the reserve kept {pct(g.holdConviction, 0)} of it, and holders grew {pct(g.holderGrowth, 0)} in {g.holderHours}h. Confirmed at the next snapshot when those large entries still hold and the reserve moved less than {pct(g.reserveDrop, 0)}. Counts of observed trades; no role or intent is named.</InfoTip>
        </p>
        <span className="text-[11px] text-muted-foreground num">{golden.met} of {golden.of} checks{golden.readAt && <> · read {dateTime(golden.readAt)} UTC</>}</span>
      </div>
      <ol className="mt-2 flex flex-col gap-1.5 sm:flex-row">
        <Step n={1} title="Setup at T" status={setup} detail={golden.setupAt ? `${dateTime(golden.setupAt)} UTC` : `${golden.met} of ${golden.of} checks`} />
        <Step n={2} title="Held at T+1" status={hold}
          detail={hold === 'done' ? `${golden.entries?.held ?? 0} of ${golden.entries?.of ?? 0} entries kept${golden.hold?.reserveChange != null ? `, reserve ${signedPct(golden.hold.reserveChange)}` : ''}`
            : hold === 'fail' ? 'Returned to Alive' : hold === 'wait' ? 'Next snapshot checks entries and reserve' : 'Needs a setup first'} />
      </ol>
      {golden.text && <p className="mt-2 text-[12px] leading-relaxed text-foreground/85"><Marked text={golden.text} /></p>}
      {!compact && <LensChecks lens={golden} className="mt-2 border-t border-border/60 pt-2" />}
      {!compact && golden.entries && golden.entries.list.length > 0 && <LargeEntries golden={golden} />}
    </section>
  );
}

/** The large entries of the setup with what each bought and sold since, and whether it still holds. */
function LargeEntries({ golden }: { golden: GoldenStage }) {
  const keep = methodology.golden.holdConviction;
  return (
    <div className="mt-2 border-t border-border/60 pt-2">
      <p className="text-[11.5px] font-semibold text-muted-foreground">Large entries of the setup <span className="font-normal num">· {count(golden.entries!.held)} of {count(golden.entries!.of)} hold</span></p>
      <table className="mt-1 w-full text-[11.5px]">
        <thead><tr className="text-muted-foreground"><th className="text-left font-normal">Wallet</th><th className="text-right font-normal">Bought</th><th className="text-right font-normal">Of reserve</th><th className="text-right font-normal">Sold since</th><th className="text-right font-normal">Kept</th></tr></thead>
        <tbody>
          {golden.entries!.list.map((entry) => {
            const kept = entry.boughtUsd > 0 ? 1 - entry.soldUsd / entry.boughtUsd : null;
            return (
              <tr key={entry.wallet} className="border-t border-white/5">
                <td className="py-1"><SolscanText href={solscanAccount(entry.wallet)} className="font-mono hover:text-primary">{shortAddress(entry.wallet)}</SolscanText></td>
                <td className="text-right num text-alive">{usd(entry.boughtUsd)}</td>
                <td className="text-right num">{pct(entry.entryShare)}</td>
                <td className="text-right num text-zombie">{usd(entry.soldUsd)}</td>
                <td className={cn('text-right num font-semibold', kept != null && kept >= keep ? 'text-golden' : 'text-zombie')}>{pct(kept == null ? null : Math.max(0, kept), 0)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
