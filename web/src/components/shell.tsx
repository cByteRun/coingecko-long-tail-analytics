import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import {
  BarChart3, Bell, Bookmark, Boxes, Compass, FileText, Menu, Rocket, Search, Star, Wallet,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { usePulse, useTokens } from '@/lib/api';
import { ago, count, pct, time } from '@/lib/format';
import { useSavedDrafts, useWatchlist } from '@/lib/saved';
import { cn } from '@/lib/utils';
import { connectAddress, useWallets, type StandardWallet } from '@/lib/wallet';
import { MarkLegend, Marked, SolanaMark, StateBadge, TokenAvatar, Transition } from './common';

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
          <Button variant="outline" size="sm" disabled={busy}><Wallet /> Connect wallet</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {wallets.map((wallet) => (
            <DropdownMenuItem key={wallet.name} onSelect={() => open(wallet)}><img src={wallet.icon} alt="" className="size-4 rounded" /> {wallet.name}</DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  return <Button variant="outline" size="sm" disabled={busy} onClick={() => open(wallets[0])}><Wallet /> {wallets[0] ? `Connect ${wallets[0].name}` : 'Check a wallet'}</Button>;
}

const topNav = [
  { label: 'Market Pulse', to: '/pulse', icon: BarChart3 },
  { label: 'Token Screener', to: '/screener', icon: Search },
  { label: 'Token Autopsy', to: '/autopsy', icon: Compass },
  { label: 'Survival Study', to: '/survival', icon: Boxes },
  { label: 'Daily Research', to: '/research', icon: FileText },
  { label: 'Watchlist', to: '/screener?watch=1', icon: Star },
  { label: 'Saved drafts', to: '/saved', icon: Bookmark },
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

/** Brand block: the product name and the age of the snapshot every screen reads. */
function Brand() {
  const pulse = usePulse('7');
  const now = useNow();
  const asOf = pulse.data?.meta.asOf ?? null;
  return (
    <Link to="/pulse" aria-label="Token Pulse home" className="flex shrink-0 items-center gap-2.5 lg:w-[213px]">
      <PulseLogo className="size-10" />
      <span className="hidden leading-none min-[420px]:block">
        <span className="block text-[19px] font-bold tracking-tight">Token <span className="brand-gradient">Pulse</span></span>
        <span className="mt-1 hidden items-center gap-1.5 whitespace-nowrap text-[11px] text-foreground/75 sm:flex">
          {asOf ? <><span className="live-dot" aria-hidden="true" /> Snapshot {time(asOf)} UTC · {ago(asOf, now)}</> : 'Solana Token Lifecycle Research'}
        </span>
      </span>
    </Link>
  );
}

/** The ecosystem every screen covers. Other networks are out of the MVP scope, so this is a label, not a picker. */
function Ecosystem() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="ecosystem-pill hidden h-9 shrink-0 items-center gap-2 rounded-lg px-2.5 text-[12.5px] md:flex">
          <SolanaMark className="h-3.5 w-4.5" />
          <span className="leading-none"><b className="block font-semibold">Solana</b><span className="block text-[10px] text-muted-foreground">ecosystem · mainnet</span></span>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-[260px]">Every screen covers Solana mainnet pools and tokens read from CoinGecko onchain data. Other networks are out of scope.</TooltipContent>
    </Tooltip>
  );
}

/** Header strip with the figures of the latest trending snapshot; each opens the view behind it. */
function PulseStrip() {
  const { data } = usePulse('7');
  if (!data?.meta.asOf || !data.insight.total) return <div className="hidden flex-1 lg:block" />;
  const chip = 'flex h-8 shrink-0 items-center gap-1.5 rounded-lg border bg-card/60 px-2.5 text-[12.5px] transition-colors hover:border-primary/40';
  return (
    <nav aria-label="Snapshot summary" className="hidden min-w-0 flex-1 items-center gap-1.5 overflow-x-auto scrollbar-thin lg:flex">
      <Link to="/screener?trending=1" className={chip}><SolanaMark className="h-3 w-4" /><b className="num">{count(data.insight.total)}</b><span className="text-muted-foreground">trending tokens</span></Link>
      <Link to="/screener?trending=1&state=Zombie" className={chip}><span className="size-2 rounded-full bg-zombie" /><b className="num">{count(data.insight.zombies)}</b><span className="text-muted-foreground">Zombie · {pct(data.insight.share, 1)}</span></Link>
      {data.brief && <Link to="/pulse#transitions" className={chip}><Bell className="size-3.5 text-primary" /><b className="num">{count(data.brief.moved)}</b><span className="text-muted-foreground">moves in 24h</span></Link>}
      {data.research && <Link to={`/research/${data.research.id}`} className={cn(chip, 'hidden 2xl:flex')}><FileText className="size-3.5 text-ring" /><span className="max-w-[260px] truncate"><Marked text={data.research.title} /></span></Link>}
    </nav>
  );
}

function TopBar({ onSearch }: { onSearch: () => void }) {
  const pulse = usePulse('7');
  const moves = pulse.data?.transitions ?? [];
  return (
    <header className="sticky top-0 z-40 flex h-[60px] items-center gap-2 border-b bg-background/85 px-3 backdrop-blur-md sm:gap-3 sm:px-4">
      <Brand />
      <Ecosystem />
      <nav aria-label="Main navigation" className="hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto scrollbar-thin sm:flex lg:hidden">
        {topNav.map((item) => <TopLink key={item.to} {...item} />)}
      </nav>
      <PulseStrip />
      <div className="mr-auto sm:hidden">
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label="Open navigation"><Menu /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {topNav.map(({ to, label, icon: Icon }) => <DropdownMenuItem key={to} asChild><Link to={to}><Icon />{label}</Link></DropdownMenuItem>)}
            <DropdownMenuItem asChild><Link to="/wallet"><Wallet />Wallet Check</Link></DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <button type="button" onClick={onSearch}
        aria-label="Search tokens"
        className="flex h-9 shrink-0 items-center gap-2 rounded-lg border bg-card/60 px-2 text-left text-[13px] text-muted-foreground hover:border-primary/40 xl:w-[230px] xl:px-3 cursor-pointer">
        <Search className="size-4 text-foreground/80" />
        <span className="hidden xl:inline">Search token or mint</span>
        <kbd className="ml-auto hidden xl:inline rounded border bg-background px-1.5 py-0.5 font-mono text-[10.5px]">⌘ K</kbd>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className="relative grid size-9 place-items-center rounded-lg hover:bg-accent cursor-pointer" aria-label="State change alerts">
            <Bell className="size-5" />
            {moves.length > 0 && <span className="absolute top-1.5 right-2 size-2 rounded-full bg-primary shadow-[0_0_8px_#27e38a]" />}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[360px]">
          <DropdownMenuLabel>Latest lifecycle moves</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {moves.length === 0 && <div className="px-2 py-3 text-xs text-muted-foreground">No moves between classified states in the last 24h. They appear from the second snapshot on.</div>}
          {moves.map((move) => (
            <DropdownMenuItem key={move.mint + move.at} asChild>
              <Link to={`/autopsy/${move.mint}`} className="flex items-center gap-2">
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

function isCurrent(to: string, location: ReturnType<typeof useLocation>, includeAnchors = false) {
  const [path, suffix] = to.split(/(?=[?#])/);
  if (location.pathname !== path && !location.pathname.startsWith(path + '/')) return false;
  if (suffix?.startsWith('#')) return location.hash === suffix;
  if (path === '/screener') return new URLSearchParams(location.search).has('watch') === !!suffix;
  return includeAnchors || !location.hash;
}

function TopLink({ to, icon: Icon, label }: { to: string; icon: typeof BarChart3; label: string }) {
  const active = isCurrent(to, useLocation(), true);
  return (
    <Link to={to} aria-current={active ? 'page' : undefined} className={cn('flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] transition-colors hover:bg-accent',
      active && 'border border-primary/35 bg-primary/15 text-primary')}>
      <Icon className="size-4" />{label}
    </Link>
  );
}

function SideLink({ to, icon: Icon, children, badge }: { to: string; icon: typeof BarChart3; children: ReactNode; badge?: ReactNode }) {
  const active = isCurrent(to, useLocation());
  return (
    <Link to={to} aria-current={active ? 'page' : undefined} className={cn('relative flex min-h-9 items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] hover:bg-accent',
      active && 'bg-gradient-to-r from-primary/20 to-primary/5 text-primary before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-primary')}>
      <Icon className="size-4 shrink-0" /><span className="min-w-0 flex-1 truncate">{children}</span>
      {badge != null && badge !== 0 && <span className="rounded-full border bg-background/70 px-1.5 text-[11px] leading-5 text-foreground/85 num">{badge}</span>}
    </Link>
  );
}

const group = 'px-3 pb-1.5 text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase';

/** Workspace navigation in the order of the demo: today's finding, the evidence behind it, then the user's own desk. */
function Sidebar() {
  const { data } = usePulse('7');
  const watchlist = useWatchlist();
  const drafts = useSavedDrafts();
  return (
    <aside className="sticky top-[60px] hidden h-[calc(100vh-60px)] w-[220px] shrink-0 flex-col overflow-y-auto border-r bg-background/90 px-2.5 py-4 lg:flex">
      <nav aria-label="Workspace navigation" className="flex flex-1 flex-col gap-4 pb-4">
        <div className="grid gap-1.5">
          <p className={group}>Find changes</p>
          <SideLink to="/pulse" icon={BarChart3}>Market Pulse</SideLink>
          <SideLink to="/pulse#transitions" icon={Bell} badge={data?.brief?.moved}>State Transitions</SideLink>
          <SideLink to="/screener" icon={Search}>Token Screener</SideLink>
        </div>
        <div className="grid gap-1.5 border-t pt-3">
          <p className={group}>Check the evidence</p>
          <SideLink to="/autopsy" icon={Compass}>Token Autopsy</SideLink>
          <SideLink to="/wallet" icon={Wallet}>Wallet Check</SideLink>
          <SideLink to="/survival" icon={Boxes}>Survival Study</SideLink>
          <SideLink to="/survival#launchpads" icon={Rocket}>Launchpads</SideLink>
        </div>
        <div className="grid gap-1.5 border-t pt-3">
          <p className={group}>Follow and share</p>
          <SideLink to="/research" icon={FileText}>Daily Research</SideLink>
          <SideLink to="/screener?watch=1" icon={Star} badge={watchlist.length}>Watchlist</SideLink>
          <SideLink to="/saved" icon={Bookmark} badge={drafts.length}>Saved drafts</SideLink>
        </div>
      </nav>
      <div className="side-card mt-auto text-[11.5px] leading-snug">
        <p className="flex items-center gap-1.5 font-semibold text-foreground"><SolanaMark className="h-3 w-4" /> Data & method</p>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 text-muted-foreground">
          <dt>Source</dt><dd className="text-right text-foreground/90"><a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer" className="hover:underline">CoinGecko API</a></dd>
          <dt>Network</dt><dd className="text-right text-foreground/90">Solana</dd>
          <dt>Snapshots</dt><dd className="text-right text-foreground/90 num">{count(data?.meta.snapshots)}</dd>
          <dt>Methodology</dt><dd className="text-right text-foreground/90">{data?.meta.methodology ?? '—'}</dd>
        </dl>
        <p className="mt-2 border-t pt-2 text-muted-foreground">Anomaly Score counts the heuristic signals that fired.</p>
        <MarkLegend className="mt-2 flex-col items-start border-t pt-2 text-[11px]" />
      </div>
    </aside>
  );
}

function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const tokens = useTokens();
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

export function Shell() {
  const [search, setSearch] = useState(false);
  const { hash, pathname, search: routeSearch } = useLocation();
  const watchlist = pathname === '/screener' && new URLSearchParams(routeSearch).has('watch');
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setSearch(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    if (!hash) { window.scrollTo({ top: 0 }); return; }
    const scrollToTarget = () => {
      const target = document.getElementById(hash.slice(1));
      if (!target) return false;
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
      target.scrollIntoView({ behavior, block: 'start' });
      return true;
    };
    if (scrollToTarget()) return;
    const main = document.querySelector('main');
    if (!main) return;
    const observer = new MutationObserver(() => {
      if (scrollToTarget()) observer.disconnect();
    });
    observer.observe(main, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [hash, pathname, watchlist]);
  return (
    <div className="workspace-shell min-h-screen">
      <div aria-hidden="true" className="workspace-ambient" />
      <TopBar onSearch={() => setSearch(true)} />
      <div className="flex">
        <Sidebar />
        <main data-screen={pathname.split('/')[1]} className="relative min-w-0 flex-1 px-3 pt-4 pb-8 sm:px-5"><Outlet /></main>
      </div>
      <SearchDialog open={search} onOpenChange={setSearch} />
    </div>
  );
}
