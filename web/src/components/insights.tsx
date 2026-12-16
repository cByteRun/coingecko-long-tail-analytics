import type { ReactNode } from 'react';
import { Link, useLocation, type Location } from 'react-router';
import {
  Activity, ArrowDownRight, ArrowLeftRight, ArrowRight, ArrowUpRight, Bookmark, Compass, Droplet, Flame, FileSearch, Footprints, Layers, ListTree, Scale, Skull, Star,
} from 'lucide-react';
import type { Autopsy, FlowRow } from '@shared/types';
import { methodology } from '@shared/methodology';
import { useAutopsy, useLiquidity, usePulse } from '@/lib/api';
import { Marked, StateBadge, TokenAvatar } from '@/components/common';
import { FlowBadge } from '@/components/liquidity';
import { count, dateTime, usd } from '@/lib/format';
import { useSavedDrafts, useWatchlist } from '@/lib/saved';
import { cn } from '@/lib/utils';

/** True when the location shows what `to` points at: same screen, same anchor, every query value of `to` present. */
export function isCurrent(to: string, location: Location) {
  const target = new URL(to, 'http://x');
  const path = target.pathname;
  if (location.pathname !== path && !location.pathname.startsWith(path + '/')) return false;
  if (target.hash) return location.hash === target.hash;
  const here = new URLSearchParams(location.search);
  if (!target.search) return !location.hash && !here.has('watch') && !here.has('trending') && !here.has('state') && !here.has('exit');
  return [...target.searchParams].every(([key, value]) => here.get(key) === value) && !location.hash;
}

const group = 'px-3 pb-1 text-[11px] font-semibold tracking-[0.09em] text-muted-foreground uppercase';

function RailLink({ to, icon: Icon, title, hint, badge, children, step }: {
  to: string; icon?: typeof Activity; title: ReactNode; hint?: ReactNode; badge?: ReactNode; children?: ReactNode; step?: number;
}) {
  const location = useLocation();
  const active = isCurrent(to, location);
  return (
    <div className={cn('rail-item', active && 'rail-item-active')}>
      <Link to={to} aria-current={active ? 'location' : undefined} className="flex items-start gap-2.5 px-3 py-1.5">
        {step != null
          ? <span aria-hidden="true" className="rail-step">{step}</span>
          : Icon && <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />}
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-medium leading-5 text-balance">{title}</span>
          {hint && <span className="block text-[11px] leading-snug text-muted-foreground">{hint}</span>}
        </span>
        {badge != null && badge !== 0 && <span className="mt-0.5 rounded-full border bg-background/70 px-1.5 text-[11px] leading-[18px] text-foreground/85 num">{badge}</span>}
      </Link>
      {children && <div className="flex flex-wrap gap-1 pr-2 pb-1.5 pl-9">{children}</div>}
    </div>
  );
}

function MiniChip({ to, label, value, tone, title }: { to: string; label: ReactNode; value: number | undefined; tone: string; title?: string }) {
  const active = isCurrent(to, useLocation());
  return (
    <Link to={to} title={title} aria-current={active ? 'location' : undefined}
      className={cn('inline-flex h-5 items-center gap-1 rounded-md border px-1.5 text-[10.5px] font-semibold whitespace-nowrap transition-colors hover:brightness-125', tone, active && 'ring-1 ring-current')}>
      {label}<span className="num opacity-85">{value ?? 0}</span>
    </Link>
  );
}

const exitTone: Record<'High' | 'Medium' | 'Low', string> = {
  High: 'border-alive/40 bg-alive/10 text-alive',
  Medium: 'border-declining/40 bg-declining/10 text-declining',
  Low: 'border-zombie/40 bg-zombie/10 text-zombie',
};

/** Anchors of the screen in view, in reading order. Only sections every load of the screen renders. */
function useScreenAnchors(location: Location): { hash: string; label: string }[] {
  const screen = location.pathname.split('/')[1];
  const hasMint = !!location.pathname.split('/')[2];
  switch (screen) {
    case 'pulse': {
      const watch = new URLSearchParams(location.search).get('scope') === 'watch';
      return [
        { hash: '#daily-brief', label: 'Daily brief' },
        ...(!watch ? [{ hash: '#the-read', label: 'The read' }] : []),
        { hash: '#outcomes', label: 'Did calls hold?' },
        { hash: '#lifecycle-mix', label: 'Lifecycle mix' },
        { hash: '#transitions', label: 'Feed · Research · Survival' },
        { hash: '#watch-snapshot', label: watch ? 'Tokens to watch' : 'More: tokens to watch' },
        ...(!watch ? [{ hash: '#why-it-matters', label: 'More: why it matters' }] : []),
      ];
    }
    case 'autopsy': return hasMint ? [
      { hash: '#wallet-map', label: 'Wallet map' }, { hash: '#status-timeline', label: 'Lifecycle story' }, { hash: '#token-evidence', label: 'Rule audit' },
      { hash: '#exit-capacity', label: 'Exit Capacity' }, { hash: '#watch-grade', label: 'Watch grade' },
    ] : [];
    case 'research': return [
      { hash: '#current-read', label: 'Now' }, { hash: '#edition-evidence', label: 'Edition evidence' }, { hash: '#tokens-to-watch', label: 'Tokens to watch' },
      { hash: '#live-update', label: 'Since publication' }, { hash: '#library', label: 'Library' },
    ];
    case 'survival': return [{ hash: '#launchpads', label: 'Launchpads' }];
    case 'screener': return [{ hash: '#token-filters', label: 'Filters' }];
    default: return [];
  }
}

/**
 * A token's route through Token Autopsy, in the order of the page: the four answers of the decision strip, the two
 * pictures behind them, then the evidence. The same for every token, so a reader learns it once.
 */
function TokenRoute({ here, data }: { here: (hash: string) => string; data?: Autopsy }) {
  const run = data?.story.since ? `${count(data.story.since.snapshots)} later snapshots · ${data.story.since.hours}h` : undefined;
  const steps = [
    { hash: '#who-trades', title: 'Who trades it', hint: 'Volume by wallet group, 24h sides' },
    { hash: '#liquidity-pulse', title: 'Liquidity', hint: 'Reserve in or out, hour by hour' },
    { hash: '#state-outcome', title: data ? `${data.outcome.hours}h after reading ${data.token.state}` : 'Historical state outcomes', hint: 'Where observed tokens stood after their first reading' },
    { hash: '#state-hold', title: 'Does the state hold?', hint: run ?? 'Run, last snapshots, what would change it' },
    { hash: '#pool-depth', title: 'Pool depth', hint: data ? `${data.depth.launchpad} → ${data.depth.pools.length || 1} pool${(data.depth.pools.length || 1) === 1 ? '' : 's'}, positions vs reserve` : 'Where it launched, pools, positions vs reserve' },
    { hash: '#category-map', title: data ? `Where does it sit among ${data.category.name} tokens?` : 'Category map', hint: data ? `${data.category.name}: depth rank ${data.category.rank ?? '—'} of ${data.category.n}` : 'Depth against tokens of the same sector' },
    { hash: '#evidence', title: 'Evidence', hint: 'Wallets, rule audit, the move, Solscan' },
  ];
  return steps.map((step, index) => <RailLink key={step.hash} step={index + 1} to={here(step.hash)} title={step.title} hint={step.hint} />);
}

const leaderKind = {
  hot: { label: 'Hot by liquidity', icon: Flame, tone: '#ff8a3d', hash: '#hot', title: 'Most heat signals on a pool that is not losing liquidity' },
  added: { label: 'Most USD added', icon: ArrowUpRight, tone: 'var(--inflow)', hash: '#liquidity-pulse', title: 'Largest reserve gain in USD over the Liquidity Flow window' },
  lost: { label: 'Most USD lost', icon: ArrowDownRight, tone: 'var(--outflow)', hash: '#liquidity-pulse', title: 'Largest reserve loss in USD over the Liquidity Flow window' },
} as const;

/** One liquidity leader in the rail: token, state, the reserve change in USD and its flow tag. */
function LeaderLink({ row, kind, snapshotId }: { row: FlowRow; kind: keyof typeof leaderKind; snapshotId: number | null }) {
  const info = leaderKind[kind];
  const Icon = info.icon;
  const delta = row.flow.reserveNow != null && row.flow.reserveBefore != null ? row.flow.reserveNow - row.flow.reserveBefore : null;
  const snapshot = snapshotId == null ? '' : `?snapshot=${snapshotId}`;
  return (
    <Link to={kind === 'hot' ? `/pulse${snapshot}${info.hash}` : `/autopsy/${row.mint}${snapshot}${info.hash}`} title={info.title}
      className="rail-item mx-1 grid gap-1 rounded-lg border px-2.5 py-2 text-[11.5px] leading-snug hover:border-primary/45"
      style={{ borderColor: `color-mix(in srgb, ${info.tone} 40%, transparent)` }}>
      <span className="flex items-center gap-1 text-[11px] font-semibold tracking-wide uppercase" style={{ color: info.tone }}><Icon className="size-3" />{info.label}</span>
      <span className="flex min-w-0 items-center gap-1.5">
        <TokenAvatar image={row.image} mint={row.mint} symbol={row.symbol} size={18} />
        <span className="truncate font-semibold">{row.symbol.toUpperCase()}</span>
        <StateBadge state={row.state} className="ml-auto px-1 py-0 text-[11px]" />
      </span>
      <span className="flex items-center justify-between gap-1 num">
        <span className="text-muted-foreground">{delta == null ? '—' : `${delta >= 0 ? '+' : '−'}${usd(Math.abs(delta))}`} · {usd(row.flow.reserveNow)}</span>
        <FlowBadge flow={row.flow} className="px-1 text-[11px]" />
      </span>
    </Link>
  );
}

/**
 * Left rail: the product's key insights rather than its screens. It follows the read every screen leads with
 * (what happened, why, what it means for a position) and the lenses that answer the organizer's goal:
 * lifecycle state, why a token was flagged, a position against the reserve, tokens to watch and the evidence.
 */
export function InsightRail({ inDrawer = false }: { inDrawer?: boolean }) {
  const location = useLocation();
  const onPulse = location.pathname === '/pulse';
  const snapshot = onPulse ? new URLSearchParams(location.search).get('snapshot') ?? undefined : undefined;
  const pulse = usePulse('7', 'trending', snapshot);
  const counts = pulse.data?.watch;
  const watchlist = useWatchlist();
  const drafts = useSavedDrafts();
  const anchors = useScreenAnchors(location);
  const onToken = location.pathname.startsWith('/autopsy/');
  const here = (hash: string) => `${location.pathname}${location.search}${hash}`;
  // Off a token the three steps open the snapshot read on Market Pulse; on a token TokenRoute opens its own sections.
  const steps = { what: '/pulse#daily-brief', why: '/pulse#the-read-why', position: '/pulse#outcomes' };
  const insight = pulse.data?.insight;
  const read = pulse.data?.read;
  const probe = usd(methodology.positionProbeUsd);
  // On a token the rail reads the same Autopsy query the screen already loaded, so it adds no request.
  const tokenMint = onToken ? location.pathname.split('/')[2] : undefined;
  const params = new URLSearchParams(location.search);
  const tokenView = useAutopsy(tokenMint, params.get('snapshot') || undefined, params.get('move') || undefined);
  const liquidity = useLiquidity(snapshot, !snapshot);
  const flow = liquidity.data;
  const flowQuery = flow?.snapshotId == null ? '' : `snapshot=${flow.snapshotId}`;
  const flowDate = flow?.meta.asOf && flow.snapshotId !== pulse.data?.meta.snapshotId ? ` · ${dateTime(flow.meta.asOf)} UTC` : '';
  const liquidityLeaders = !onToken && flow?.leaders && flow.hot && (flow.leaders.added || flow.leaders.lost || flow.hot.rows[0]) && (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-1 border-t pt-2.5">
      <p className={group}>Liquidity leaders · {flow.hours}h{flowDate}</p>
      {flow.hot.rows[0] && <LeaderLink row={flow.hot.rows[0]} kind="hot" snapshotId={flow.snapshotId} />}
      {flow.leaders.added && <LeaderLink row={flow.leaders.added} kind="added" snapshotId={flow.snapshotId} />}
      {flow.leaders.lost && <LeaderLink row={flow.leaders.lost} kind="lost" snapshotId={flow.snapshotId} />}
    </div>
  );
  const liquidityFlow = !onToken && (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5 border-t pt-2.5">
      <p className={group}>Liquidity · {methodology.liquidityFlow.hours}h{flowDate}</p>
      <RailLink to={`/pulse${flowQuery ? `?${flowQuery}` : ''}#liquidity-map`} icon={Droplet} title="Liquidity Flow" hint={<Marked text={flow?.text[0] ?? 'Reserve now against the same pool earlier'} />}>
        {flow && flow.read > 0 && (['Inflow', 'Outflow'] as const).map((level) => (
          <MiniChip key={level} to={`/screener?flow=${level}&sort=${level === 'Inflow' ? 'flow' : 'outflow'}${flowQuery ? `&${flowQuery}` : ''}`} label={level} value={flow.counts[level]}
            tone={level === 'Inflow' ? 'border-inflow/45 text-inflow' : 'border-outflow/45 text-outflow'} title={`Classified tokens with liquidity ${level} over ${flow.hours}h`} />
        ))}
        {flow && flow.removed.length > 0 && <MiniChip to={`/screener?lp=removed&sort=outflow${flowQuery ? `&${flowQuery}` : ''}`} label="LP removed" value={flow.removed.length} tone="border-zombie/45 text-zombie" title="Constant-product pools where depth fell beyond the price move" />}
      </RailLink>
      <RailLink to={`/survival${flowQuery ? `?${flowQuery}` : ''}#liquidity-pools`} icon={Layers} title="Liquidity between pools" />
      <RailLink to="/survival#markers" icon={Skull} title="Signals before fading" hint={flow?.track ? <Marked text={flow.track.text.at(-1) ?? flow.track.text[0] ?? ''} /> : 'Flows, Golden and exit, read again later'} />
    </div>
  );
  if (inDrawer) {
    return (
      <section aria-label="Market liquidity insights" className="grid shrink-0 gap-2">
        {liquidityLeaders}
        {liquidityFlow}
      </section>
    );
  }
  return (
    <aside className="insight-rail sticky top-[60px] hidden h-[calc(100vh-60px-var(--ticker-h))] w-[232px] shrink-0 flex-col overflow-y-auto border-r bg-background/90 px-2 py-3 scrollbar-thin lg:flex">
      <nav aria-label="Key insights" className="flex flex-col gap-3 pb-3">
        <p className={group}>Methodology</p>
        <Link to="/guide" className={cn('flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-[13px] font-semibold text-primary transition-colors hover:bg-primary/20',
          location.pathname === '/guide' && 'bg-primary/20')}>
          <Compass className="size-4 shrink-0" /><span className="min-w-0 flex-1">How to use Token Pulse</span><ArrowRight className="size-3.5 shrink-0" />
        </Link>
        <Link to="/proof" aria-current={location.pathname === "/proof" ? "page" : undefined} className="rounded-lg border px-3 py-2 text-[13px] font-semibold hover:bg-primary/10 aria-[current=page]:border-primary/40 aria-[current=page]:text-primary">Why trust Token Pulse?</Link>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
          <p className={group}>{onToken ? 'This token over time' : 'The question'}</p>
          {onToken ? <TokenRoute here={here} data={tokenView.data} /> : <>
            <RailLink step={1} to={steps.what} title="Which tokens moved" hint={<Marked text={read?.tags.what ?? 'Moves between states'} />} badge={pulse.data?.brief?.moved} />
            <RailLink step={2} to={steps.why} title="Which rule fired" hint={<Marked text={read?.tags.why ?? 'Signals, wallets and metrics at the move'} />} />
            <RailLink step={3} to={steps.position} title="Did past signals hold" hint={<Marked text={read?.answers?.held ?? 'Confirmation and controls'} />} badge={!pulse.data?.confirm ? undefined : `${pulse.data.confirm.held}/${pulse.data.confirm.held + pulse.data.confirm.reverted + pulse.data.confirm.onward}`} />
          </>}
        </div>

        {liquidityLeaders}

        {!onToken && <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5 border-t pt-2.5">
          <p className={group}>Key insights</p>
          <RailLink to="/pulse#lifecycle-mix" icon={Activity} title="Which state grew" hint={<Marked text={read?.answers?.mix ?? 'Six states in this snapshot'} />} badge={counts ? count(counts.trending) : undefined} />
          <RailLink to="/screener?trending=1&state=Zombie&sort=score" icon={Skull} title="Why tokens read Zombie" hint={<Marked text={read?.tags.why ?? 'Zombie signals that fired'} />} badge={insight?.zombies} />
          <RailLink to="/feed" icon={ArrowLeftRight} title="Lifecycle Feed" hint="Every move today, and did it hold" />
          <RailLink to="/research#edition-evidence" icon={Layers} title="Daily Research" hint={pulse.data?.research ? <Marked text={pulse.data.research.title} /> : "Today's edition and its evidence"} />
          <RailLink to="/pulse#why-it-matters" icon={FileSearch} title="Why it matters" hint="Sources behind the read" />
          <RailLink to="/screener?trending=1&exit=Low&sort=liquidity" icon={Scale} title="Position vs. reserve" hint={<Marked text={read?.tags.position ?? `Exit Capacity of ${probe}, estimate by reserve`} />}>
            {counts?.exitCounts && (['High', 'Medium', 'Low'] as const).map((level) => (
              <MiniChip key={level} to={`/screener?trending=1&exit=${level}&sort=liquidity`} label={level} value={counts.exitCounts?.[level]} tone={exitTone[level]}
                title={`Trending tokens where a ${probe} position is at Exit Capacity ${level}`} />
            ))}
          </RailLink>
        </div>}

        {liquidityFlow}

        {anchors.length > 0 && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5 border-t pt-2.5">
            <p className={cn(group, 'flex items-center gap-1.5')}><ListTree className="size-3" /> On this screen</p>
            {anchors.map(({ hash, label }) => <RailLink key={hash} to={here(hash)} icon={Footprints} title={label} />)}
          </div>
        )}

        <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5 border-t pt-2.5">
          <p className={group}>Your desk</p>
          <RailLink to="/watchlist" icon={Star} title="My watchlist" badge={watchlist.length} />
          <RailLink to="/saved" icon={Bookmark} title="Saved drafts" badge={drafts.length} />
        </div>
      </nav>
      <p className="mt-auto flex items-center gap-1.5 px-3 pt-2 text-[10.5px] leading-snug text-muted-foreground"><Droplet className="size-3 shrink-0" />Exit Capacity is an estimate by reserve. Liquidity Flow names where USD entered or left a pool, not why.</p>
    </aside>
  );
}
