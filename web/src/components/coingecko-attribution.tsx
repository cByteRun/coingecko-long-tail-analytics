import { ProviderMark } from './external';
import { cn } from '@/lib/utils';

const label = 'Powered by CoinGecko API';

export function CoinGeckoAttribution({ className, compact = false, snapshot, labelClassName }: {
  className?: string;
  compact?: boolean;
  snapshot?: string;
  labelClassName?: string;
}) {
  return (
    <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer"
      title={label} aria-label={snapshot ? `${label}. ${snapshot}` : label} className={cn('inline-flex shrink-0 items-center gap-2 text-foreground', className)}>
      <ProviderMark provider="cg" size={20} />
      <span className={compact ? 'sr-only' : labelClassName ?? 'hidden sm:block'}>
        <span className="block font-semibold">{label}</span>
        {snapshot && <span className="num block text-[11px] text-muted-foreground">{snapshot}</span>}
      </span>
    </a>
  );
}
