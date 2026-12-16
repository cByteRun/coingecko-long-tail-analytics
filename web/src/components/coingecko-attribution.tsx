import { cn } from '@/lib/utils';

const label = 'Powered by CoinGecko API';

export function CoinGeckoAttribution({ className, compact = false, snapshot }: {
  className?: string;
  compact?: boolean;
  snapshot?: string;
}) {
  return (
    <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer"
      title={label} className={cn('inline-flex shrink-0 items-center gap-2 text-foreground', className)}>
      <img src="/coingecko.ico" alt="" width="20" height="20" className="size-5 shrink-0" />
      <span className={compact ? 'sr-only min-[1920px]:not-sr-only min-[1920px]:text-xs' : undefined}>
        <span className="block font-semibold">{label}</span>
        {snapshot && <span className="num block text-[11px] text-muted-foreground">{snapshot}</span>}
      </span>
    </a>
  );
}
