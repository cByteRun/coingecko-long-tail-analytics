import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import {
  BarChart3, Bell, Bookmark, Boxes, Compass, FileText, Menu, Pause, Play, Rocket, Search, Star, Wallet,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { usePulse, useTokens } from '@/lib/api';
import { ago } from '@/lib/format';
import { cn } from '@/lib/utils';
import { connectAddress, useWallets, type StandardWallet } from '@/lib/wallet';
import { StateBadge, TokenAvatar, Transition } from './common';

export function PulseLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 28" className={cn('h-7 w-10', className)} aria-hidden>
      <path d="M1 16h7l4-11 6 19 5-14 3 6h12" fill="none" stroke="#27e38a" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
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

function TopBar({ onSearch, motion, toggleMotion }: { onSearch: () => void; motion: boolean; toggleMotion: () => void }) {
  const pulse = usePulse('7');
  const moves = pulse.data?.transitions ?? [];
  return (
    <header className="sticky top-0 z-40 flex h-[54px] items-center gap-2 border-b bg-background/85 px-3 backdrop-blur-md sm:gap-4 sm:px-4">
      <Link to="/pulse" aria-label="Token Pulse home" className="flex shrink-0 items-center gap-2 lg:w-[198px]">
        <PulseLogo />
        <span className="hidden leading-none min-[420px]:block">
          <span className="block text-[19px] font-bold tracking-tight">Token Pulse</span>
          <span className="hidden whitespace-nowrap text-[10px] sm:block text-foreground/80">Solana Token Lifecycle Intelligence</span>
        </span>
      </Link>
      <nav aria-label="Main navigation" className="hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto scrollbar-thin sm:flex">
        {topNav.map((item) => <TopLink key={item.to} {...item} />)}
      </nav>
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
        className="flex h-9 shrink-0 items-center gap-2 rounded-lg border bg-card/60 px-2 text-left text-[13px] text-muted-foreground hover:border-primary/40 2xl:px-3 cursor-pointer">
        <Search className="size-4 text-foreground/80" />
        <span className="hidden 2xl:inline">Search tokens</span>
        <kbd className="hidden 2xl:inline rounded border bg-background px-1.5 py-0.5 font-mono text-[10.5px]">⌘ K</kbd>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className="relative grid size-9 place-items-center rounded-lg hover:bg-accent cursor-pointer" aria-label="State change alerts">
            <Bell className="size-5" />
            {moves.length > 0 && <span className="absolute top-1.5 right-2 size-2 rounded-full bg-primary shadow-[0_0_8px_#27e38a]" />}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[360px]">
          <DropdownMenuLabel>Latest state transitions</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {moves.length === 0 && <div className="px-2 py-3 text-xs text-muted-foreground">No transitions yet. They appear from the second snapshot on.</div>}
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
      <Button variant="ghost" size="icon" className="size-8 shrink-0 motion-reduce:hidden" onClick={toggleMotion}
        aria-label={motion ? 'Pause ambient motion' : 'Resume ambient motion'} title={motion ? 'Pause ambient motion' : 'Resume ambient motion'}>
        {motion ? <Pause /> : <Play />}
      </Button>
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

function SideLink({ to, icon: Icon, children }: { to: string; icon: typeof BarChart3; children: ReactNode }) {
  const active = isCurrent(to, useLocation());
  return (
    <Link to={to} aria-current={active ? 'page' : undefined} className={cn('flex min-h-9 items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] hover:bg-accent',
      active && 'bg-primary/15 text-primary')}>
      <Icon className="size-4 shrink-0" />{children}
    </Link>
  );
}

function Sidebar() {
  return (
    <aside className="sticky top-[54px] hidden h-[calc(100vh-54px)] w-[205px] shrink-0 overflow-y-auto border-r bg-background/90 px-2.5 py-4 lg:block">
      <nav aria-label="Workspace navigation" className="flex flex-col gap-0.5">
        <p className="px-3 pb-1.5 text-xs text-muted-foreground">Explore</p>
        <SideLink to="/pulse" icon={BarChart3}>Market Pulse</SideLink>
        <SideLink to="/pulse#transitions" icon={Bell}>State Transitions</SideLink>
        <SideLink to="/screener" icon={Search}>Token Screener</SideLink>
        <SideLink to="/autopsy" icon={Compass}>Token Autopsy</SideLink>
        <SideLink to="/survival" icon={Boxes}>Survival Study</SideLink>
        <SideLink to="/survival#launchpads" icon={Rocket}>Launchpads</SideLink>
        <p className="px-3 pt-4 pb-1.5 text-xs text-muted-foreground">Workspace</p>
        <SideLink to="/screener?watch=1" icon={Star}>Watchlist</SideLink>
        <SideLink to="/wallet" icon={Wallet}>Wallet Check</SideLink>
        <SideLink to="/research" icon={FileText}>Daily Research</SideLink>
        <SideLink to="/saved" icon={Bookmark}>Saved drafts</SideLink>
      </nav>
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
  const [motion, setMotion] = useState(() => {
    try { return localStorage.getItem('token-pulse-motion') !== 'paused'; } catch { return true; }
  });
  const toggleMotion = () => {
    try { localStorage.setItem('token-pulse-motion', motion ? 'paused' : 'playing'); } catch { /* in-memory preference still applies */ }
    setMotion(!motion);
  };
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
    <div className="workspace-shell min-h-screen" data-motion={motion ? 'playing' : 'paused'}>
      <div aria-hidden="true" className="workspace-ambient" />
      <TopBar onSearch={() => setSearch(true)} motion={motion} toggleMotion={toggleMotion} />
      <div className="flex">
        <Sidebar />
        <main data-screen={pathname.split('/')[1]} className="relative min-w-0 flex-1 px-3 pt-4 pb-8 sm:px-5"><Outlet /></main>
      </div>
      <SearchDialog open={search} onOpenChange={setSearch} />
    </div>
  );
}
