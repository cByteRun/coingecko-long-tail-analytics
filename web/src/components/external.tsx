import coinGeckoMark from '@/assets/providers/coingecko.png?inline';
import geckoTerminalMark from '@/assets/providers/geckoterminal.png?inline';
import solscanMark from '@/assets/providers/solscan.png?inline';
import { useTokenIndex } from '@/lib/api';
import { tokenLinks, type LinkKey } from '@shared/links';
import { cn } from '@/lib/utils';

/**
 * Where to go next for one token: the main pool's chart and trades on GeckoTerminal, the mint on Solscan and, when
 * CoinGecko lists the coin, its CoinGecko page. The URLs come from `shared/links.ts`, which offers a link only when it
 * resolves to this token's page; an unavailable one is drawn disabled and its tooltip says to check it by hand.
 * Interface copy only.
 */

const look: Record<LinkKey, string> = {
  gt: 'text-[#8dc63f] border-[#8dc63f]/40 hover:bg-[#8dc63f]/10',
  solscan: 'text-[#4fc3f7] border-[#4fc3f7]/40 hover:bg-[#4fc3f7]/10',
  cg: 'text-[#8dc63f] border-[#8dc63f]/40 hover:bg-[#8dc63f]/10',
};

const providerMarks: Record<LinkKey, string> = { gt: geckoTerminalMark, solscan: solscanMark, cg: coinGeckoMark };

export function ProviderMark({ provider, size = 16 }: { provider: LinkKey; size?: number }) {
  return <img src={providerMarks[provider]} alt="" width={size} height={size} className="shrink-0" />;
}

type TokenSources = { mint: string; pool?: string | null; coingeckoId?: string | null; className?: string };

/** Source links for a row. Keep the row's own click from firing. */
export function ExternalIcons(props: TokenSources) {
  return <ExternalButtons {...props} compact />;
}

export function ExternalButtons({ mint, pool, coingeckoId, className, compact = false }: TokenSources & { compact?: boolean }) {
  const buttonClass = cn(
    'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border bg-background/40 font-semibold transition-colors',
    compact ? 'min-h-7 min-w-7 px-1.5 text-[11px]' : 'min-h-9 min-w-9 px-2 text-xs',
  );
  return (
    <span className={cn('inline-flex items-center gap-1.5', compact ? 'flex-nowrap' : 'flex-wrap', className)}>
      {tokenLinks(mint, pool, coingeckoId).map(({ key, href, title, missing, label }) => {
        const content = <><ProviderMark provider={key} size={compact ? 14 : 18} />{!compact && <span className="hidden sm:inline">{label}</span>}</>;
        return href ? (
          <a key={key} href={href} target="_blank" rel="noreferrer" title={title} aria-label={title}
            onClick={(event) => event.stopPropagation()} className={cn(buttonClass, look[key])}>
            {content}
          </a>
        ) : (
          <span key={key} role="link" aria-disabled="true" title={`${title}. ${missing}`} aria-label={`${title}. ${missing}`} data-link={key}
            onClick={(event) => event.stopPropagation()}
            className={cn(buttonClass, 'cursor-not-allowed border-dashed text-muted-foreground opacity-60')}>
            {content}{!compact && <span className="hidden text-[10.5px] font-normal sm:inline">· unavailable</span>}
          </span>
        );
      })}
    </span>
  );
}

export function ProviderLink({ provider, href, title, label, className }: {
  provider: LinkKey; href: string | null; title: string; label: string; className?: string;
}) {
  const content = <><ProviderMark provider={provider} /><span className="hidden sm:inline">{label}</span></>;
  const classes = cn('inline-flex items-center justify-center gap-1.5', className);
  if (!href) {
    const unavailable = `${title} unavailable. Check the Solana address.`;
    return <span role="link" aria-disabled="true" aria-label={unavailable} title={unavailable} className={cn(classes, 'opacity-60')}>{content}</span>;
  }
  return <a href={href} target="_blank" rel="noreferrer" aria-label={title} title={title} className={classes}>{content}</a>;
}

/** Account addresses stay visible as evidence at every viewport width. */
export function SolscanText({ href, children, className }: { href: string | null; children: string; className?: string }) {
  if (!href) return <span className={className} title="Invalid Solana address">{children}</span>;
  return (
    <a href={href} target="_blank" rel="noreferrer" aria-label={`Open ${children} on Solscan`}
      className={cn('inline-flex items-center gap-1.5', className)}>
      {children}<ProviderMark provider="solscan" size={14} />
      <span className="hidden font-sans sm:inline">Solscan</span>
    </a>
  );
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
