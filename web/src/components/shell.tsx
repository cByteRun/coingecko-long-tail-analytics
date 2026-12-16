import { SectionNav, useSectionIndex } from '@/components/section-nav';
import { findingPath } from '@/components/path';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import {
  Activity, BarChart3, Bell, Bookmark, Boxes, ChevronDown, Compass, FileText, Menu, Search, Star, Wallet,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { usePulse, useTokenIndex } from '@/lib/api';
import { ago, time } from '@/lib/format';
import { cn } from '@/lib/utils';
import { connectAddress, useWallets, type StandardWallet } from '@/lib/wallet';
import { useWatchlist } from '@/lib/saved';
import { SolanaMark, StateBadge, TokenAvatar, Transition } from './common';
import { DailyResearchLink, InsightRail, MarketLiquidityNav } from './insights';
import { ProviderLink } from './external';
import { CoinGeckoAttribution } from './coingecko-attribution';
import { InsightTicker } from './ticker';
import { PulseBar } from './pulsebar';

export function PulseLogo({ className }: { className?: string }) {
  return <img src="/token-pulse.svg" width="36" height="36" className={cn('size-9 shrink-0 object-contain', className)} alt="" />;
}

/** Header button: asks an installed Solana wallet for its public address and opens Wallet Check. Read-only. */
function ConnectWallet() {
  const wallets = useWallets();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const open = async (wallet?: StandardWallet) => {
    if (!wallet) { navigate('/wallet'); return; }
    setBusy(true);
    try { navigate('/wallet', { state: { address: await connectAddress(wallet) } }); } catch { navigate('/wallet'); } finally { setBusy(false); }
  };
  if (wallets.length > 1) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" disabled={busy} aria-label="Connect wallet"><Wallet /><span className="hidden min-[1800px]:inline">Connect wallet</span></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {wallets.map((wallet) => (
            <DropdownMenuItem key={wallet.name} onSelect={() => open(wallet)}><img src={wallet.icon} alt="" className="size-4 rounded" /> {wallet.name}</DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  const label = wallets[0] ? `Connect ${wallets[0].name}` : 'Check a wallet';
  return <Button variant="outline" size="sm" disabled={busy} aria-label={label} onClick={() => open(wallets[0])}><Wallet /><span className="hidden min-[1800px]:inline">{label}</span></Button>;
}

/**
 * Screens of the product. They sit in the header; the left rail holds the insights, not the screens. The first three
 * carry the visit (what moved, what is new since, which tokens): they always show. The rest fold into More below
 * `wideNav`, so no tab hides behind a scroll without a scrollbar.
 */
const primaryScreens = 3;
const screens = [
  { label: 'Market Pulse', to: '/pulse', icon: BarChart3 },
  { label: 'Lifecycle Feed', to: '/feed', icon: Activity },
  { label: 'Token Screener', to: '/screener', icon: Search },
  { label: 'Token Autopsy', to: '/autopsy', icon: Compass },
  { label: 'My Watchlist', to: '/watchlist', icon: Star },
  { label: 'Wallet Check', to: '/wallet', icon: Wallet },
  { label: 'Survival Study', to: '/survival', icon: Boxes },
  { label: 'Daily Research', to: '/research', icon: FileText },
];

/** Re-renders every minute so snapshot ages stay current. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/**
 * One snapshot for every screen: when the shell's Market Pulse read reports a new `snapshotId`, every other live query
 * is refetched at once, so the feed, Daily Research's current read, Screener and Autopsy move to it together rather than
 * on their own timers. Queries pinned to a snapshot keep their key and are left as they are.
 */
function useSnapshotSync(snapshotId: number | undefined) {
  const client = useQueryClient();
  const seen = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (snapshotId == null) return;
    if (seen.current != null && seen.current !== snapshotId) {
      void client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== 'pulse' && !query.queryKey.slice(1).some((part) => typeof part === 'string' && /^\d+$/.test(part)) });
    }
    seen.current = snapshotId;
  }, [client, snapshotId]);
}

/** Brand block: the product name and the age of the snapshot every screen reads. */
function Brand() {
  const pulse = usePulse('7');
  useSnapshotSync(pulse.data?.meta.snapshotId);
  const now = useNow();
  const asOf = pulse.data?.meta.asOf ?? null;
  return (
    <Link to="/pulse" aria-label="Token Pulse home" className="flex shrink-0 items-center gap-2.5 lg:w-[170px] min-[1360px]:w-[220px]">
      <PulseLogo className="size-10" />
      <span className="block min-w-0 leading-none">
        <span className="block text-sm font-bold sm:text-[19px] tracking-tight">Token <span className="brand-gradient">Pulse</span></span>
        <span className="mt-1 block text-xs text-muted-foreground sm:hidden">Solana</span>
        <span className="mt-1 hidden items-center gap-1.5 whitespace-nowrap text-[11px] text-foreground/75 sm:flex">
          {asOf ? <><span className="live-dot shrink-0" aria-hidden="true" /><span className="truncate" title={`Snapshot ${time(asOf)} UTC · ${ago(asOf, now)}`}>Snapshot {time(asOf)} UTC · {ago(asOf, now)}</span></> : 'Solana token lifecycle research'}
        </span>
      </span>
    </Link>
  );
}

const resourceLinkClass = 'grid h-9 w-10 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground';

function HeaderResources() {
  return (
    <nav aria-label="Platform integrations" className="col-span-4 row-start-2 flex min-w-0 items-center gap-0.5 rounded-lg border bg-card/60 p-0.5 sm:ml-auto sm:shrink-0">
      <CoinGeckoAttribution labelClassName="text-balance sm:max-[1360px]:hidden min-[1360px]:whitespace-nowrap" className="min-h-9 min-w-0 flex-1 shrink justify-center rounded-md bg-primary/10 px-2 text-[11px] leading-tight hover:bg-primary/20 sm:text-xs" />
      <a href="https://solana.com/ecosystem" target="_blank" rel="noreferrer"
        aria-label="Solana ecosystem" title="Solana ecosystem" className={resourceLinkClass}>
        <SolanaMark className="h-3.5 w-4.5" />
      </a>
      <ProviderLink provider="solscan" href="https://solscan.io/" title="Solscan block explorer" label="Solscan"
        className="h-9 min-w-10 rounded-md px-2 text-xs font-semibold hover:bg-accent max-[1360px]:[&_span]:hidden" />
      <ProviderLink provider="gt" href="https://www.geckoterminal.com/solana/pools" title="Solana pools on GeckoTerminal" label="GeckoTerminal"
        className="h-9 min-w-10 rounded-md px-2 text-xs font-semibold hover:bg-accent max-[1360px]:[&_span]:hidden" />
    </nav>
  );
}

function MobileNavigation() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const research = usePulse('7').data?.research;
  const groups = [
    { title: 'Screens', links: screens.filter(({ to }) => to !== '/research') },
    { title: 'Methodology', links: [
      { to: '/guide', label: 'How to use Token Pulse', icon: Compass },
      { to: '/proof', label: 'Why trust Token Pulse?', icon: FileText },
    ] },
    { title: 'Your desk', links: [{ to: '/saved', label: 'Saved drafts', icon: Bookmark }] },
  ];
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" className="lg:hidden" aria-label="Open navigation"><Menu /></Button>
      </DialogTrigger>
      <DialogContent onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (event.target instanceof Element && event.target.closest('a[href]')) setOpen(false);
      }} className="top-0 bottom-0 left-0 flex w-[min(320px,90vw)] max-w-none translate-none flex-col overflow-y-auto rounded-none p-4">
        <DialogHeader>
          <DialogTitle className="pr-12">Token Pulse</DialogTitle>
          <DialogDescription className="sr-only">Research screens, market liquidity and methodology</DialogDescription>
        </DialogHeader>
        <MarketLiquidityNav />
        <DailyResearchLink title={research?.title} />
        {groups.map(({ title, links }) => (
          <nav key={title} aria-label={title} className="grid shrink-0 gap-1 border-t pt-2.5">
            <p className="px-3 pb-1 text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">{title}</p>
            {links.map(({ to, label, icon: Icon }) => {
              const active = pathname === to || pathname.startsWith(to + '/');
              return <Link key={to} to={to} aria-current={active ? 'page' : undefined}
                className={cn('flex min-h-11 items-center gap-3 rounded-md px-3 text-sm hover:bg-accent', active && 'bg-accent text-primary')}><Icon className="size-4 shrink-0" />{label}</Link>;
            })}
          </nav>
        ))}
      </DialogContent>
    </Dialog>
  );
}

function MobileAttribution() {
  const asOf = usePulse('7').data?.meta.asOf;
  return (
    <footer className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t px-3 py-3 text-xs text-muted-foreground sm:hidden">
      <CoinGeckoAttribution className="min-h-10" />
      <span>{asOf ? `Snapshot ${time(asOf)} UTC · ${ago(asOf)}` : 'Waiting for the first snapshot'}</span>
    </footer>
  );
}

function TopBar({ onSearch }: { onSearch: () => void }) {
  const pulse = usePulse('7');
  const moves = pulse.data?.transitions ?? [];
  const watchlist = useWatchlist();
  const badges: Record<string, { value: number; tone: string; title: string }> = {
    '/feed': { value: pulse.data?.brief?.moved ?? moves.length, tone: 'bg-primary/15 text-primary', title: 'Moves between classified states in the 24h before the snapshot' },
    '/watchlist': { value: watchlist.length, tone: 'bg-primary/15 text-primary', title: 'Saved tokens' },
  };
  return (
    <header className="app-header sticky top-0 z-40 grid h-[var(--header-h)] grid-cols-[auto_minmax(0,1fr)_auto_auto] grid-rows-[54px_44px] items-center gap-x-2 border-b bg-background/85 px-3 backdrop-blur-md sm:flex sm:gap-3 sm:px-4 lg:max-[1360px]:gap-2">
      <MobileNavigation />
      <Brand />
      <nav aria-label="Screens" className="hidden h-full min-w-0 flex-1 items-stretch gap-0.5 overflow-x-auto overflow-y-hidden [scrollbar-width:none] lg:flex">
        {screens.slice(0, primaryScreens).map((item) => <ScreenTab key={item.to} {...item} badge={badges[item.to]} />)}
        <span className="hidden min-[2240px]:contents">{screens.slice(primaryScreens).map((item) => <ScreenTab key={item.to} {...item} badge={badges[item.to]} />)}</span>
        <MoreScreens />
      </nav>
      <HeaderResources />
      <button type="button" onClick={onSearch}
        aria-label="Search tokens"
        className="flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border bg-card/60 px-2 text-left text-[13px] text-muted-foreground hover:border-primary/40 min-[1800px]:w-[220px] min-[1800px]:px-3 cursor-pointer">
        <Search className="size-4 text-foreground/80" />
        <span className="hidden min-[1800px]:inline">Search token or mint</span>
        <kbd className="ml-auto hidden min-[1800px]:inline rounded border bg-background px-1.5 py-0.5 font-mono text-[10.5px]">⌘ K</kbd>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className="relative hidden size-9 sm:grid place-items-center rounded-lg hover:bg-accent cursor-pointer" aria-label="State change alerts">
            <Bell className="size-5" />
            {moves.length > 0 && <span className="absolute top-1.5 right-2 size-2 rounded-full bg-primary shadow-[0_0_8px_#27e38a]" />}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[360px]">
          <DropdownMenuLabel>Latest lifecycle moves</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild><Link to="/feed" className="font-medium text-primary"><Activity />Open Lifecycle Feed</Link></DropdownMenuItem>
          <DropdownMenuSeparator />
          {moves.length === 0 && <div className="px-2 py-3 text-xs text-muted-foreground">No moves between classified states in the last 24h. They appear from the second snapshot on.</div>}
          {moves.map((move) => (
            <DropdownMenuItem key={move.mint + move.at} asChild>
              <Link to={findingPath(move.mint, pulse.data?.meta.snapshotId, move.at)} className="flex items-center gap-2">
                <TokenAvatar image={move.image} mint={move.mint} symbol={move.symbol} size={22} />
                <span className="w-16 truncate font-medium">{move.symbol}</span>
                <Transition from={move.from} to={move.to} />
                <span className="ml-auto text-[11px] text-muted-foreground">{ago(move.at)}</span>
              </Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <ConnectWallet />
    </header>
  );
}

/** Header tab of one screen; any route under the screen, filters included, keeps it current. */
/** The screens past the first three, in a keyboard-reachable menu, below the width that fits every tab. */
function MoreScreens() {
  const { pathname } = useLocation();
  const more = screens.slice(primaryScreens);
  const current = more.find(({ to }) => pathname === to || pathname.startsWith(to + '/'));
  return (
    <div className="flex min-[2240px]:hidden">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-current={current ? 'page' : undefined}
            className={cn('screen-tab relative flex shrink-0 cursor-pointer items-center gap-1 px-2.5 text-[13px] text-foreground/75 hover:text-foreground', current && 'text-primary hover:text-primary')}>
            {current?.label ?? 'More'} <ChevronDown className="size-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {more.map(({ to, label, icon: Icon }) => <DropdownMenuItem key={to} asChild><Link to={to}><Icon />{label}</Link></DropdownMenuItem>)}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild><Link to="/guide"><Compass />How to use Token Pulse</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/proof"><Compass />Why trust Token Pulse?</Link></DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function ScreenTab({ to, icon: Icon, label, badge }: { to: string; icon: typeof BarChart3; label: string; badge?: { value: number; tone: string; title: string } }) {
  const { pathname } = useLocation();
  const active = pathname === to || pathname.startsWith(to + '/');
  return (
    <Link to={to} aria-current={active ? 'page' : undefined}
      className={cn('screen-tab relative flex shrink-0 items-center gap-1.5 px-2.5 text-[13px] text-foreground/75 transition-colors hover:text-foreground', active && 'text-primary hover:text-primary')}>
      <Icon className="hidden size-4 min-[1800px]:block" />{label}
      {badge && badge.value > 0 && <span title={badge.title} className={cn('rounded-full px-1.5 py-px text-[10px] leading-4 font-semibold num', badge.tone)}>{badge.value}</span>}
    </Link>
  );
}

function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const tokens = useTokenIndex(open);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = tokens.data?.tokens ?? [];
    if (!q) return list.filter((row) => row.trendingRank != null).sort((a, b) => a.trendingRank! - b.trendingRank!).slice(0, 8);
    return list.filter((row) => row.symbol.toLowerCase().includes(q) || row.name.toLowerCase().includes(q) || row.mint.toLowerCase() === q
      || row.pool.toLowerCase() === q || row.launchpad.toLowerCase().includes(q)).slice(0, 10);
  }, [query, tokens.data]);
  const isMint = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(query.trim());
  const go = (mint: string) => { onOpenChange(false); setQuery(''); navigate(`/autopsy/${mint}`); };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Search tokens</DialogTitle>
          <DialogDescription>Symbol, name, launchpad, or paste any Solana mint to run a Token Autopsy.</DialogDescription>
        </DialogHeader>
        <Input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="e.g. BONK or a mint address"
          onKeyDown={(event) => { if (event.key === 'Enter') { if (results[0]) go(results[0].mint); else if (isMint) go(query.trim()); } }} />
        <div className="flex max-h-[360px] flex-col gap-0.5 overflow-y-auto scrollbar-thin">
          {isMint && !results.some((row) => row.mint === query.trim()) && (
            <button type="button" onClick={() => go(query.trim())} className="rounded-md px-2 py-2 text-left text-sm hover:bg-accent cursor-pointer">Autopsy for {query.trim()}</button>
          )}
          {results.map((row) => (
            <button key={row.mint} type="button" onClick={() => go(row.mint)} className="flex items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-accent cursor-pointer">
              <TokenAvatar image={row.image} mint={row.mint} symbol={row.symbol} size={26} />
              <span className="min-w-0 flex-1"><span className="block font-medium">{row.symbol}</span><span className="block truncate text-xs text-muted-foreground">{row.name} · {row.launchpad}</span></span>
              <StateBadge state={row.state} />
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Scrolls to the card a link names and keeps it there while the screen settles: Token Autopsy draws its cards as their
 * data arrives, so content above the target grows after the first jump. The target is re-aligned on each change for
 * `settleMs`, the wait for a target that is not drawn yet ends after `waitMs`, and any scroll, key or touch by the reader
 * ends both. The card reached is marked for a moment.
 */
function scrollToHash(id: string, samePage: boolean) {
  const waitMs = 20000;
  const settleMs = 2500;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let foundAt = 0;
  let marked: Element | null = null;
  let frame = 0;
  const align = () => {
    // Radix holds the page scroll lock until the drawer finishes closing.
    if (document.body.hasAttribute('data-scroll-locked')) return false;
    const target = document.getElementById(decodeURIComponent(id));
    if (!target) return false;
    // Clear the sticky top bar and status strip: the page's scroll padding, or the card's own margin when larger.
    const margin = Math.max(parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0, parseFloat(getComputedStyle(target).scrollMarginTop) || 0);
    const offset = target.getBoundingClientRect().top - margin;
    if (Math.abs(offset) > 4) {
      // The first jump within a page glides; after a page change and while re-aligning, it is instant so it cannot overshoot.
      window.scrollTo({ top: window.scrollY + offset, behavior: !foundAt && samePage && !reduced ? 'smooth' : 'instant' });
    }
    if (!foundAt) {
      foundAt = performance.now();
      marked = target;
      target.classList.add('hash-target');
      window.setTimeout(() => target.classList.remove('hash-target'), 1800);
    }
    return true;
  };
  const check = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      align();
      if (foundAt && performance.now() - foundAt > settleMs) stop();
    });
  };
  const main = document.querySelector('main');
  const observer = new MutationObserver(check);
  if (main) observer.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
  observer.observe(document.body, { attributes: true, attributeFilter: ['data-scroll-locked'] });
  const resize = new ResizeObserver(check);
  if (main) resize.observe(main);
  const giveUp = window.setTimeout(() => stop(), waitMs);
  const settle = window.setTimeout(() => { if (foundAt) stop(); }, settleMs + 200);
  const byReader = () => stop();
  const events = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
  events.forEach((name) => window.addEventListener(name, byReader, { passive: true, once: true }));
  function stop() {
    observer.disconnect();
    resize.disconnect();
    cancelAnimationFrame(frame);
    window.clearTimeout(giveUp);
    window.clearTimeout(settle);
    events.forEach((name) => window.removeEventListener(name, byReader));
  }
  align();
  return () => {
    stop();
    marked?.classList.remove('hash-target');
  };
}

export function Shell() {
  const [search, setSearch] = useState(false);
  const { hash, key, pathname, search: routeSearch } = useLocation();
  const watchlist = pathname === '/screener' && new URLSearchParams(routeSearch).has('watch');
  const anchorSearch = hash ? routeSearch : '';
  const anchorKey = hash ? key : '';
  const content = useRef<HTMLDivElement>(null);
  const sectionIndex = useSectionIndex(content);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setSearch(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const lastPath = useRef(pathname);
  useEffect(() => {
    const samePage = lastPath.current === pathname;
    lastPath.current = pathname;
    if (!hash) { window.scrollTo({ top: 0 }); return; }
    return scrollToHash(hash.slice(1), samePage);
  }, [hash, pathname, watchlist, anchorSearch, anchorKey]);
  return (
    // On Token Autopsy the moving market ticker would compete with the token's evidence, so it is left out.
    <div className="workspace-shell min-h-screen" style={pathname.startsWith('/autopsy') ? { '--ticker-h': '0px' } as React.CSSProperties : undefined}>
      <div aria-hidden="true" className="workspace-ambient" />
      <TopBar onSearch={() => setSearch(true)} />
      <div className="flex">
        <InsightRail currentSection={sectionIndex.current} sectionNav={<SectionNav index={sectionIndex} />} />
        <main data-screen={pathname.split('/')[1]} className="relative min-w-0 flex-1 px-3 pt-4 pb-[calc(var(--ticker-h)+2rem)] sm:px-5">
          <PulseBar />
          <SectionNav index={sectionIndex} mobile />
          <div ref={content}><Outlet /></div>
        </main>
      </div>
      {!pathname.startsWith('/autopsy') && <InsightTicker />}
      <MobileAttribution />
      <SearchDialog open={search} onOpenChange={setSearch} />
    </div>
  );
}
