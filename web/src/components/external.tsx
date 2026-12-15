import { ArrowUpRight, CandlestickChart, ScanSearch } from 'lucide-react';
import { useTokenIndex } from '@/lib/api';
import { tokenLinks, type LinkKey } from '@shared/links';
import { cn } from '@/lib/utils';

/**
 * Where to go next for one token: the main pool's chart and trades on GeckoTerminal, the mint on Solscan and, when
 * CoinGecko lists the coin, its CoinGecko page. The URLs come from `shared/links.ts`, which offers a link only when it
 * resolves to this token's page; an unavailable one is drawn disabled and its tooltip says to check it by hand.
 * Interface copy only.
 */

function GeckoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="14.5" cy="9.5" r="2.2" fill="currentColor" />
    </svg>
  );
}

const look: Record<LinkKey, { icon: typeof ScanSearch | typeof GeckoMark; tone: string }> = {
  gt: { icon: CandlestickChart, tone: 'text-[#8dc63f] border-[#8dc63f]/40 hover:bg-[#8dc63f]/10' },
  solscan: { icon: ScanSearch, tone: 'text-[#4fc3f7] border-[#4fc3f7]/40 hover:bg-[#4fc3f7]/10' },
  cg: { icon: GeckoMark, tone: 'text-[#8dc63f] border-[#8dc63f]/40 hover:bg-[#8dc63f]/10' },
};

export const externalLinks = (mint: string, pool?: string | null, coingeckoId?: string | null) =>
  tokenLinks(mint, pool, coingeckoId).map((link) => ({ ...link, ...look[link.key] }));

const disabled = 'cursor-not-allowed border-dashed border-border/70 text-muted-foreground/60 opacity-60';

/** Icon links for a table row: stopPropagation keeps the row's own click (open the preview) from firing. */
export function ExternalIcons({ mint, pool, coingeckoId, className }: { mint: string; pool?: string | null; coingeckoId?: string | null; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      {externalLinks(mint, pool, coingeckoId).map(({ key, href, title, missing, icon: Icon, tone }) => href ? (
        <a key={key} href={href} target="_blank" rel="noreferrer" title={title} aria-label={title} onClick={(event) => event.stopPropagation()}
          className={cn('grid size-6 place-items-center rounded-md border bg-background/40 transition-colors', tone)}>
          <Icon className="size-3.5" />
        </a>
      ) : (
        <span key={key} role="link" aria-disabled="true" title={`${title}. ${missing}`} aria-label={`${title}. ${missing}`} data-link={key}
          onClick={(event) => event.stopPropagation()} className={cn('grid size-6 place-items-center rounded-md border bg-background/40', disabled)}>
          <Icon className="size-3.5" />
        </span>
      ))}
    </span>
  );
}

/** Labeled buttons for a page or panel header. */
export function ExternalButtons({ mint, pool, coingeckoId, className }: { mint: string; pool?: string | null; coingeckoId?: string | null; className?: string }) {
  return (
    <span className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {externalLinks(mint, pool, coingeckoId).map(({ key, href, title, missing, label, icon: Icon, tone }) => href ? (
        <a key={key} href={href} target="_blank" rel="noreferrer" title={title}
          className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg border bg-background/40 px-2.5 text-[12.5px] font-semibold transition-colors', tone)}>
          <Icon className="size-4" />{label}<ArrowUpRight className="size-3 opacity-70" />
        </a>
      ) : (
        <span key={key} role="link" aria-disabled="true" title={`${title}. ${missing}`} data-link={key}
          className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg border bg-background/40 px-2.5 text-[12.5px] font-semibold', disabled)}>
          <Icon className="size-4" />{label}<span className="text-[10.5px] font-normal">· not available</span>
        </span>
      ))}
    </span>
  );
}

/** A plain text link to Solscan for a wallet, pool or transaction; plain text when the address does not validate. */
export function SolscanText({ href, children, className }: { href: string | null; children: React.ReactNode; className?: string }) {
  if (!href) return <span className={className} title={`Not a valid Solana address. Check the external link by hand.`}>{children}</span>;
  return <a href={href} target="_blank" rel="noreferrer" className={className}>{children}</a>;
}

/** Main pool by mint from the newest snapshot's Token Screener rows, for rows that do not carry their pool (feed, watchlist). */
// One map per token list, shared by every caller: a feed tile calls this hook once per move.
const poolMaps = new WeakMap<object, Map<string, string>>();
const noPools = new Map<string, string>();
export function usePoolOf() {
  const data = useTokenIndex().data;
  if (!data) return noPools;
  let map = poolMaps.get(data);
  if (!map) poolMaps.set(data, map = new Map(data.tokens.map((row) => [row.mint, row.pool])));
  return map;
}
