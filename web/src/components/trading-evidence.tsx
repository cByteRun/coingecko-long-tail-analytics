import { Link } from 'react-router';
import type { ExitLevel, WalletHolding } from '@shared/types';
import { methodology } from '@shared/methodology';
import { pct } from '@/lib/format';

export const goldenStageLabel = { confirmed: 'Golden', setup: 'Golden setup', lost: 'Golden lost', candidate: 'Golden candidate' } as const;

export const exitTone: Record<ExitLevel, string> = {
  High: 'text-alive bg-alive/12 border-alive/35',
  Medium: 'text-declining bg-declining/12 border-declining/40',
  Low: 'text-zombie bg-zombie/12 border-zombie/40',
  Unknown: 'text-unknown bg-unknown/12 border-unknown/40',
};

export function TradingEvidence({ mint, score, signals, entries }: {
  mint: string;
  score: number | null;
  signals: { label: string; hit: boolean }[];
  entries?: WalletHolding['largeEntries'];
}) {
  const hits = signals.filter((signal) => signal.hit);
  return (
    <div className="grid gap-1 text-[11.5px] leading-snug">
      <Link to={`/autopsy/${mint}#trading-structure`} onClick={(event) => event.stopPropagation()} className="w-fit font-semibold hover:text-primary hover:underline">
        {score == null ? 'Zombie signals unavailable' : `${score}/${methodology.signalCount} Zombie signals`}
      </Link>
      {hits.length > 0 && <span className="text-muted-foreground">{hits.map(({ label }) => label).join(' · ')}</span>}
      <span className="text-muted-foreground" title={entries ? `Trade read ${new Date(entries.at).toISOString()} · large entry threshold: ${pct(methodology.golden.entryShare)} of pool reserve` : undefined}>
        {entries?.read === 'hold' && entries.of > 0
          ? `${entries.held} of ${entries.of} large entries held`
          : entries ? `${entries.of} large entries in setup window` : 'Large entries unread'}
      </span>
    </div>
  );
}
