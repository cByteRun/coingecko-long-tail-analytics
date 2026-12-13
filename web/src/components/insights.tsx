import { useMemo, type ReactNode } from 'react';
import { Link, useLocation, type Location } from 'react-router';
import {
  Activity, ArrowLeftRight, Bookmark, Droplet, FileSearch, Footprints, Layers, ListTree, Scale, Skull, Sparkles, Star,
} from 'lucide-react';
import type { ExitLevel, TokenRow, WatchGrade } from '@shared/types';
import { methodology } from '@shared/methodology';
import { usePulse, useTokens } from '@/lib/api';
import { count, usd } from '@/lib/format';
import { useSavedDrafts, useWatchlist } from '@/lib/saved';
import { cn } from '@/lib/utils';
import { grades } from './watch';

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

/** Counts behind the rail badges: the trending tokens of the selected or latest snapshot, the population Daily Research reads. */
function useLensCounts(snapshot?: string) {
  const tokens = useTokens(snapshot);
  return useMemo(() => {
    const trending = (tokens.data?.tokens ?? []).filter((row) => row.trendingRank != null);
    const by = <K extends string>(key: (row: TokenRow) => K | null | undefined) => trending.reduce<Partial<Record<K, number>>>((acc, row) => {
      const value = key(row);
      if (value) acc[value] = (acc[value] ?? 0) + 1;
      return acc;
    }, {});
    return {
      ready: !!tokens.data?.meta.asOf,
      trending: trending.length,
      exit: by<ExitLevel>((row) => row.probe?.level),
      grade: by<WatchGrade>((row) => row.lens?.grade),
    };
  }, [tokens.data]);
}

const group = 'px-3 pb-1 text-[10.5px] font-semibold tracking-[0.09em] text-muted-foreground uppercase';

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
          <span className="block truncate text-[13px] font-medium leading-5">{title}</span>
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
        { hash: '#transitions', label: 'State transitions' },
        { hash: '#outcomes', label: 'Did calls hold?' },
        ...(!watch ? [{ hash: '#the-read', label: 'The read' }] : []),
        { hash: '#lifecycle-mix', label: 'Lifecycle mix' },
        { hash: '#watch-snapshot', label: 'Tokens to watch' },
        { hash: '#watch-track', label: 'Watch grade history' },
        ...(!watch ? [{ hash: '#why-it-matters', label: 'Why it matters' }] : []),
      ];
    }
    case 'autopsy': return hasMint ? [
      { hash: '#status-timeline', label: 'Lifecycle story' }, { hash: '#token-evidence', label: 'Evidence' },
      { hash: '#exit-capacity', label: 'Exit Capacity' }, { hash: '#watch-grade', label: 'Watch grade' },
    ] : [];
    case 'research': return [
      { hash: '#edition-evidence', label: 'Edition evidence' }, { hash: '#tokens-to-watch', label: 'Tokens to watch' },
      { hash: '#live-update', label: 'Since publication' }, { hash: '#library', label: 'Library' },
    ];
    case 'survival': return [{ hash: '#launchpads', label: 'Launchpads' }];
    case 'screener': return [{ hash: '#token-filters', label: 'Filters' }];
    default: return [];
  }
}

/**
 * Left rail: the product's key insights rather than its screens. It follows the read every screen leads with
 * (what happened, why, what it means for a position) and the lenses that answer the organizer's goal:
 * lifecycle state, why a token was flagged, a position against the reserve, tokens to watch and the evidence.
 */
export function InsightRail() {
  const location = useLocation();
  const onPulse = location.pathname === '/pulse';
  const snapshot = onPulse ? new URLSearchParams(location.search).get('snapshot') ?? undefined : undefined;
  const pulse = usePulse('7', 'trending', snapshot);
  const counts = useLensCounts(snapshot);
  const dated = snapshot ? '&snapshot=' + encodeURIComponent(snapshot) : '';
  const watchlist = useWatchlist();
  const drafts = useSavedDrafts();
  const anchors = useScreenAnchors(location);
  const onToken = location.pathname.startsWith('/autopsy/');
  const here = (hash: string) => `${location.pathname}${location.search}${hash}`;
  // On a token the three steps open its own sections; elsewhere they open the snapshot read on Market Pulse.
  const steps = onToken
    ? { what: here('#status-timeline'), why: here('#token-evidence'), position: here('#exit-capacity') }
    : { what: '/pulse#the-read-what', why: '/pulse#the-read-why', position: '/pulse#the-read-position' };
  const insight = pulse.data?.insight;
  const probe = usd(methodology.positionProbeUsd);
  return (
    <aside className="insight-rail sticky top-[60px] hidden h-[calc(100vh-60px-var(--ticker-h))] w-[232px] shrink-0 flex-col overflow-y-auto border-r bg-background/90 px-2 py-3 scrollbar-thin lg:flex">
      <nav aria-label="Key insights" className="flex flex-col gap-3 pb-3">
        <div className="grid gap-0.5">
          <p className={group}>{onToken ? 'Read this token' : 'Read the snapshot'}</p>
          <RailLink step={1} to={steps.what} title="What happened" hint="The state and the move" />
          <RailLink step={2} to={steps.why} title="Why it happened" hint="Signals and metrics behind it" />
          <RailLink step={3} to={steps.position} title="Position impact" hint={`A ${probe} position vs. the reserve`} />
        </div>

        <div className="grid gap-0.5 border-t pt-2.5">
          <p className={group}>Key insights</p>
          <RailLink to="/pulse#lifecycle-mix" icon={Activity} title="Lifecycle state" hint="Alive, Declining, Zombie, Dormant, Reviving, Unknown" badge={counts.ready ? count(counts.trending) : undefined} />
          <RailLink to="/pulse#transitions" icon={ArrowLeftRight} title="State transitions" hint="Recorded moves between states" badge={pulse.data?.brief?.moved} />
          <RailLink to="/screener?trending=1&state=Zombie&sort=score" icon={Skull} title="Why it was flagged" hint="Zombie signals that fired" badge={insight?.zombies} />
          <RailLink to="/screener?trending=1&exit=Low&sort=liquidity" icon={Scale} title="Position vs. reserve" hint={`Exit Capacity of ${probe}`}>
            {(['High', 'Medium', 'Low'] as const).map((level) => (
              <MiniChip key={level} to={`/screener?trending=1&exit=${level}&sort=liquidity`} label={level} value={counts.exit[level]} tone={exitTone[level]}
                title={`Trending tokens where a ${probe} position is at Exit Capacity ${level}`} />
            ))}
          </RailLink>
          <RailLink to={onPulse ? here('#watch-snapshot') : '/pulse#watch-snapshot'} icon={Sparkles} title="Tokens to watch" hint="Why each one is worth a revisit">
            {(['Golden', 'Revival', 'Clean'] as const).map((grade) => {
              const { icon: Icon, tone, definition } = grades[grade];
              return <MiniChip key={grade} to={`/screener?trending=watch&grade=${grade}&sort=grade${dated}`} label={<><Icon className="size-3" />{grade}</>} value={counts.grade[grade]} tone={tone} title={`${grade}: ${definition}`} />;
            })}
          </RailLink>
          <RailLink to="/pulse#why-it-matters" icon={FileSearch} title="Evidence" hint="Why it matters, with sources" />
          <RailLink to="/research#edition-evidence" icon={Layers} title="Daily insight" hint="Today's edition and its evidence" />
        </div>

        {anchors.length > 0 && (
          <div className="grid gap-0.5 border-t pt-2.5">
            <p className={cn(group, 'flex items-center gap-1.5')}><ListTree className="size-3" /> On this screen</p>
            {anchors.map(({ hash, label }) => <RailLink key={hash} to={here(hash)} icon={Footprints} title={label} />)}
          </div>
        )}

        <div className="grid gap-0.5 border-t pt-2.5">
          <p className={group}>Your desk</p>
          <RailLink to="/screener?watch=1" icon={Star} title="My watchlist" badge={watchlist.length} />
          <RailLink to="/saved" icon={Bookmark} title="Saved drafts" badge={drafts.length} />
        </div>
      </nav>
      <p className="mt-auto flex items-center gap-1.5 px-3 pt-2 text-[10.5px] leading-snug text-muted-foreground"><Droplet className="size-3 shrink-0" />Exit Capacity is an estimate by reserve.</p>
    </aside>
  );
}
