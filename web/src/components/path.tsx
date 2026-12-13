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

/**
 * Token Autopsy opened from a finding: the snapshot the finding was read at and the move it names, so the page opens
 * on that reading even after newer snapshots arrive. Without a snapshot the link opens the latest observation.
 */
export function findingPath(mint: string, snapshot?: string | number | null, move?: string | null, hash = '') {
  const query = new URLSearchParams();
  if (snapshot != null) query.set('snapshot', String(snapshot));
  if (snapshot != null && move) query.set('move', move);
  const search = query.toString();
  return `/autopsy/${mint}${search ? `?${search}` : ''}${hash}`;
}

export function EvidencePath({ mint, snapshot, move, className }: { mint: string; snapshot?: string | number | null; move?: string | null; className?: string }) {
  return (
    <span className={cn('flex flex-wrap items-center gap-1 text-[11px]', className)} aria-label="Evidence for this move">
      {steps.map(([hash, label], index) => (
        <Link key={hash} to={findingPath(mint, snapshot, move, hash)} onClick={(event) => event.stopPropagation()}
          className="rounded-full border px-1.5 py-[1px] text-muted-foreground hover:border-primary/50 hover:text-primary">
          <span className="num text-[10px] opacity-70">{index + 1}</span> {label}
        </Link>
      ))}
    </span>
  );
}
