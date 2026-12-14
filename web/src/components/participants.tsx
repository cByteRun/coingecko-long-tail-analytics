import { Users } from 'lucide-react';
import { methodology } from '@shared/methodology';
import { walletSides } from '@shared/participants';
import type { Metrics } from '@shared/types';
import { InfoTip } from '@/components/common';
import { count, pct } from '@/lib/format';

const parts = [
  { key: 'buyOnly', label: 'Bought only', color: 'var(--alive)' },
  { key: 'both', label: 'Bought and sold', color: '#a78bfa' },
  { key: 'sellOnly', label: 'Sold only', color: 'var(--zombie)' },
] as const;

/**
 * Participant Breakdown: who made the main pool's 24h trading, by wallet side, from CoinGecko counts.
 * Interface copy only: the shares are counts, the cutoff tick is the Zombie Detector parameter.
 */
export function ParticipantBreakdown({ metrics }: { metrics: Metrics }) {
  const sides = walletSides(metrics);
  const cut = methodology.signals.cycling;
  return (
    <section aria-label="Participant Breakdown" className="rounded-lg border p-3">
      <p className="flex items-center gap-2 text-[13.5px] font-semibold"><Users className="size-4 text-primary" /> Participant Breakdown
        <InfoTip>Main-pool wallets of the last 24h from CoinGecko wallet, buyer and seller counts. Bought and sold = buyers + sellers − wallets. Wallets that trade both ways have several possible causes; no role is named. The tick marks the “Same wallets buy and sell” Zombie signal at {pct(cut, 0)}.</InfoTip></p>
      {!sides ? <p className="mt-1.5 text-[12px] text-muted-foreground">CoinGecko reported no buyer and seller counts for this pool.</p> : <>
        <div className="relative mt-2 flex h-3 overflow-hidden rounded-full bg-muted" role="img"
          aria-label={parts.map((part) => `${part.label} ${pct(sides[part.key])}`).join(', ')}>
          {parts.map((part) => <span key={part.key} style={{ width: `${(sides[part.key] * 100).toFixed(2)}%`, background: part.color }} />)}
        </div>
        <ul className="grid grid-cols-3 gap-1 text-[11.5px]">
          {parts.map((part) => (
            <li key={part.key} className="min-w-0">
              <span className="flex items-center gap-1 text-muted-foreground"><span className="size-2 shrink-0 rounded-full" style={{ background: part.color }} />{part.label}</span>
              <strong className="num text-foreground">{pct(sides[part.key])}</strong> <span className="num text-muted-foreground">· {count(sides.counts[part.key])}</span>
            </li>
          ))}
        </ul>
        <p className="mt-1.5 text-[11px] text-muted-foreground">{count(sides.wallets)} wallets in 24h · Zombie signal at {pct(cut, 0)} bought and sold</p>
      </>}
    </section>
  );
}
