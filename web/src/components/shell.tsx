import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import {
  BarChart3, Bell, BookOpen, ChevronDown, ChevronUp, Compass, FileText, Layers, LineChart, Rocket, Search, Star, Wallet, Wrench, Boxes,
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

function current(pathname: string) {
  if (pathname.startsWith('/screener')) return { label: 'Token Screener', icon: BarChart3, to: '/screener' };
  if (pathname.startsWith('/research')) return { label: 'Daily Research', icon: BarChart3, to: '/research' };
  return null;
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
  { label: 'Survival Study', to: '/survival', icon: Boxes },
  { label: 'Research', to: '/research#library', icon: FileText, match: '/research-library' },
  { label: 'Token Explorer', to: '/autopsy', icon: Compass },
  { label: 'Launchpads', to: '/survival#launchpads', icon: Rocket, match: '/launchpads' },
  { label: 'Watchlists', to: '/screener?watch=1', icon: Star, match: '/watch' },
];

function TopBar({ onSearch }: { onSearch: () => void }) {
  const { pathname } = useLocation();
  const extra = current(pathname);
  const pulse = usePulse('7');
  const moves = pulse.data?.transitions ?? [];
  return (
    <header className="sticky top-0 z-40 flex h-[54px] items-center gap-4 border-b bg-background/85 px-4 backdrop-blur-md">
      <Link to="/pulse" className="flex shrink-0 items-center gap-2 lg:w-[198px]">
        <PulseLogo />
        <span className="leading-none">
          <span className="block text-[19px] font-bold tracking-tight">Token Pulse</span>
          <span className="hidden whitespace-nowrap text-[10px] sm:block text-foreground/80">Solana Token Lifecycle Intelligence</span>
        </span>
      </Link>
      <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto scrollbar-thin">
        <TopLink to="/pulse" icon={BarChart3} label="Market Pulse" />
        {extra && <TopLink to={extra.to} icon={extra.icon} label={extra.label} />}
        {topNav.map((item) => <TopLink key={item.label} to={item.to} icon={item.icon} label={item.label} match={item.match} />)}
      </nav>
      <button type="button" onClick={onSearch}
        className="hidden h-9 w-[290px] shrink-0 whitespace-nowrap items-center gap-2 rounded-lg border bg-card/60 px-3 text-left text-[13px] text-muted-foreground hover:border-primary/40 xl:flex cursor-pointer">
        <Search className="size-4 text-foreground/80" />
        <span className="min-w-0 flex-1 truncate">Search tokens, pools, or launchpads...</span>
        <kbd className="rounded border bg-background px-1.5 py-0.5 font-mono text-[10.5px]">⌘ K</kbd>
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
      <ConnectWallet />
    </header>
  );
}

function TopLink({ to, icon: Icon, label, match }: { to: string; icon: typeof BarChart3; label: string; match?: string }) {
  const { pathname } = useLocation();
  const active = match ? false : pathname.startsWith(to.split(/[?#]/)[0]);
  return (
    <Link to={to} className={cn('flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] text-foreground/85 transition-colors hover:bg-accent hover:text-foreground',
      active && 'border border-primary/35 bg-primary/15 text-primary')}>
      <Icon className="size-4" />{label}
    </Link>
  );
}

function SideLink({ to, icon: Icon, children }: { to: string; icon?: typeof BarChart3; children: ReactNode }) {
  const { pathname, search, hash } = useLocation();
  const [base, extra = ''] = to.split(/(?=[?#])/);
  const active = pathname.startsWith(base) && (extra ? (search + hash).includes(extra.slice(1)) : !search.includes('watch') && !hash);
  return (
    <Link to={to} className={cn('flex h-10 items-center gap-3 rounded-lg px-3 text-[13.5px] text-foreground/90 transition-colors hover:bg-accent',
      active && 'border border-primary/30 bg-primary/15 text-foreground')}>
      {Icon && <Icon className="size-[18px]" />}{children}
    </Link>
  );
}

function Group({ icon: Icon, label, children, initial = true }: { icon: typeof BarChart3; label: string; children: ReactNode; initial?: boolean }) {
  const [open, setOpen] = useState(initial);
  return (
    <div>
      <button type="button" onClick={() => setOpen(!open)} className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-[13.5px] text-foreground/90 hover:bg-accent cursor-pointer">
        <Icon className="size-[18px]" /> <span className="flex-1 whitespace-nowrap text-left">{label}</span>
        {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
      </button>
      {open && <div className="flex flex-col gap-0.5 pb-1">{children}</div>}
    </div>
  );
}

function Sidebar() {
  const { pathname } = useLocation();
  const explorer = pathname.startsWith('/screener') ? { label: 'Token Screener', to: '/screener', icon: Search }
    : pathname.startsWith('/autopsy') ? { label: 'Token Autopsy', to: '/autopsy', icon: Search } : { label: 'Token Explorer', to: '/screener', icon: Search };
  return (
    <aside className="sticky top-[54px] hidden h-[calc(100vh-54px)] w-[214px] shrink-0 flex-col overflow-x-hidden overflow-y-auto border-r bg-[#050f0a]/80 px-2.5 pt-5 pb-4 scrollbar-thin lg:flex">
      <p className="px-3 pb-2 text-[12.5px] text-foreground/80">Overview</p>
      <nav className="flex flex-col gap-0.5">
        <SideLink to="/pulse" icon={BarChart3}>Market Pulse</SideLink>
        <SideLink to={explorer.to} icon={explorer.icon}>{explorer.label}</SideLink>
        <SideLink to="/wallet" icon={Wallet}>Wallet Check</SideLink>
        <Group icon={Layers} label="Lifecycle Analytics">
          <SubLink to="/screener?view=states">Lifecycle States</SubLink>
          <SubLink to="/survival">Cohort &amp; Survival</SubLink>
          <SubLink to="/pulse#transitions">State Transitions</SubLink>
        </Group>
        <Group icon={BookOpen} label="Research" initial>
          <SubLink to="/research" activeWhen="/research">Daily Research</SubLink>
          <SubLink to="/research#library">Thematic Reports</SubLink>
          <SubLink to="/survival#launchpads">Launchpad Studies</SubLink>
        </Group>
        <Group icon={Wrench} label="Tools" initial={false}>
          <SubLink to="/autopsy">Token Autopsy</SubLink>
          <SubLink to="/research#share">Share Card Studio</SubLink>
        </Group>
        <SideLink to="/screener?watch=1" icon={Star}>Watchlists</SideLink>
        <SideLink to="/pulse#transitions" icon={Bell}>Alerts</SideLink>
      </nav>
      <div className="mt-6 rounded-xl border bg-card/70 p-3.5">
        <div className="flex items-start gap-2.5">
          <LineChart className="mt-0.5 size-7 shrink-0 text-primary" />
          <p className="text-[15px] leading-tight font-semibold">Get deeper with <span className="text-[16.5px]">Survival Study</span></p>
        </div>
        <p className="mt-3 text-[12.5px] leading-snug text-foreground/80">Track how Solana tokens survive from launch to D90+.</p>
        <Button asChild className="mt-3 w-full"><Link to="/survival">Open Study →</Link></Button>
      </div>
      <svg viewBox="0 0 214 160" className="pointer-events-none mt-auto -mx-2.5 -mb-4 w-[calc(100%+1.25rem)] shrink-0 opacity-90" aria-hidden>
        <defs>
          <linearGradient id="wave" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#27e38a" stopOpacity=".35" /><stop offset="1" stopColor="#27e38a" stopOpacity="0" /></linearGradient>
        </defs>
        <path d="M0 120 C 50 110, 70 40, 120 50 S 190 20, 214 0 L214 160 L0 160Z" fill="url(#wave)" />
        <path d="M0 120 C 50 110, 70 40, 120 50 S 190 20, 214 0" fill="none" stroke="#27e38a" strokeOpacity=".6" />
        <path d="M0 140 C 60 130, 90 80, 140 85 S 200 60, 214 45" fill="none" stroke="#27e38a" strokeOpacity=".25" />
      </svg>
    </aside>
  );
}

function SubLink({ to, children, activeWhen }: { to: string; children: ReactNode; activeWhen?: string }) {
  const { pathname } = useLocation();
  const active = activeWhen ? pathname.startsWith(activeWhen) : false;
  return (
    <Link to={to} className={cn('ml-[26px] flex h-[30px] items-center gap-2.5 rounded-lg px-3 text-[13.5px] text-foreground/85 hover:bg-accent',
      active && 'ml-0 border border-primary/30 bg-primary/15 text-foreground')}>
      {active && <BarChart3 className="size-4" />}{children}
    </Link>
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
  const { hash, pathname } = useLocation();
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
  }, [hash, pathname]);
  return (
    <div className="min-h-screen">
      <TopBar onSearch={() => setSearch(true)} />
      <div className="flex">
        <Sidebar />
        <main className="min-w-0 flex-1 px-3 pt-4 pb-8 sm:px-5"><Outlet /></main>
      </div>
      <SearchDialog open={search} onOpenChange={setSearch} />
    </div>
  );
}
