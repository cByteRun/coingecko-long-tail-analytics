import { Link } from 'react-router';
import { cn } from '@/lib/utils';

/**
 * The evidence path of one move, in reading order: who traded around it, which pool it traded in, whether it held.
 * Each step opens its section in Token Autopsy; the transactions behind it open on Solscan from there.
 */
const steps = [
  ['#trading-structure', 'Who traded'],
  ['#pool-migration', 'Which pool'],
  ['#state-durability', 'Did it hold'],
] as const;

export function EvidencePath({ mint, snapshot, className }: { mint: string; snapshot?: string | number | null; className?: string }) {
  const query = snapshot != null ? `?snapshot=${snapshot}` : '';
  return (
    <span className={cn('flex flex-wrap items-center gap-1 text-[11px]', className)} aria-label="Evidence for this move">
      {steps.map(([hash, label], index) => (
        <Link key={hash} to={`/autopsy/${mint}${query}${hash}`} onClick={(event) => event.stopPropagation()}
          className="rounded-full border px-1.5 py-[1px] text-muted-foreground hover:border-primary/50 hover:text-primary">
          <span className="num text-[10px] opacity-70">{index + 1}</span> {label}
        </Link>
      ))}
    </span>
  );
}
