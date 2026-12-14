import { ArrowUpRight, CandlestickChart, ScanSearch } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Where to go next for one token: the main pool's chart and trades on GeckoTerminal, the mint on Solscan and, when
 * CoinGecko lists the coin, its CoinGecko page. Every token row, preview and Autopsy carries the same set, so a finding
 * can be checked on the source terminal and onchain. Interface copy only.
 */
export const externalLinks = (mint: string, pool?: string | null, coingeckoId?: string | null) => [
  {
    key: 'gt', label: 'GeckoTerminal', short: 'Chart', title: pool ? 'Main pool chart and trades on GeckoTerminal' : 'Token on GeckoTerminal',
    href: pool ? `https://www.geckoterminal.com/solana/pools/${pool}` : `https://www.geckoterminal.com/solana/tokens/${mint}`,
    icon: CandlestickChart, tone: 'text-[#8dc63f] border-[#8dc63f]/40 hover:bg-[#8dc63f]/10',
  },
  {
    key: 'solscan', label: 'Solscan', short: 'Onchain', title: 'Mint, holders and transfers on Solscan',
    href: `https://solscan.io/token/${mint}`, icon: ScanSearch, tone: 'text-[#4fc3f7] border-[#4fc3f7]/40 hover:bg-[#4fc3f7]/10',
  },
  ...(coingeckoId ? [{
    key: 'cg', label: 'CoinGecko', short: 'Coin', title: 'Coin page on CoinGecko',
    href: `https://www.coingecko.com/en/coins/${coingeckoId}`, icon: GeckoMark, tone: 'text-[#8dc63f] border-[#8dc63f]/40 hover:bg-[#8dc63f]/10',
  }] : []),
];

function GeckoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="14.5" cy="9.5" r="2.2" fill="currentColor" />
    </svg>
  );
}

/** Icon links for a table row: stopPropagation keeps the row's own click (open the preview) from firing. */
export function ExternalIcons({ mint, pool, coingeckoId, className }: { mint: string; pool?: string | null; coingeckoId?: string | null; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      {externalLinks(mint, pool, coingeckoId).map(({ key, href, title, icon: Icon, tone }) => (
        <a key={key} href={href} target="_blank" rel="noreferrer" title={title} aria-label={title} onClick={(event) => event.stopPropagation()}
          className={cn('grid size-6 place-items-center rounded-md border bg-background/40 transition-colors', tone)}>
          <Icon className="size-3.5" />
        </a>
      ))}
    </span>
  );
}

/** Labeled buttons for a page or panel header. */
export function ExternalButtons({ mint, pool, coingeckoId, className }: { mint: string; pool?: string | null; coingeckoId?: string | null; className?: string }) {
  return (
    <span className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {externalLinks(mint, pool, coingeckoId).map(({ key, href, title, label, icon: Icon, tone }) => (
        <a key={key} href={href} target="_blank" rel="noreferrer" title={title}
          className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg border bg-background/40 px-2.5 text-[12.5px] font-semibold transition-colors', tone)}>
          <Icon className="size-4" />{label}<ArrowUpRight className="size-3 opacity-70" />
        </a>
      ))}
    </span>
  );
}
