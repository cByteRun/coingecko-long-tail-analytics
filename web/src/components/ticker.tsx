import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowRight, ChevronUp, Database, FileText, Pause, Play, Skull, Sparkles, Star } from 'lucide-react';
import type { TokenRow } from '@shared/types';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { usePulse, useTokens } from '@/lib/api';
import { ago, count, dateTime, pct } from '@/lib/format';
import { toggleWatch, useWatchlist } from '@/lib/saved';
import { cn } from '@/lib/utils';
import { Marked, StateBadge, TokenAvatar } from './common';
import { GradeChip, grades } from './watch';

const gradeRank = { Golden: 3, Revival: 2, Clean: 1 } as const;
const maxWatch = 10;
const maxMoves = 8;

/** Star that adds a token to the personal watchlist, or removes it. */
function WatchStar({ mint, symbol }: { mint: string; symbol: string }) {
  const on = useWatchlist().includes(mint);
  const label = `${on ? 'Remove' : 'Add'} $${symbol.toUpperCase()} ${on ? 'from' : 'to'} My watchlist`;
  return (
    <button type="button" onClick={() => toggleWatch(mint)} aria-pressed={on} aria-label={label} title={label}
      className={cn('grid size-6 shrink-0 place-items-center rounded-md transition-colors hover:bg-accent cursor-pointer', on ? 'text-[#f5c84c]' : 'text-muted-foreground')}>
      <Star className={cn('size-3.5', on && 'fill-current')} />
    </button>
  );
}

function Group({ icon: Icon, label, to, tone, children }: { icon: typeof Star; label: string; to: string; tone: string; children: ReactNode }) {
  return (
    <div className="flex shrink-0 items-center gap-1.5 pr-6">
      <Link to={to} className={cn('ticker-label', tone)}><Icon className="size-3.5" />{label}</Link>
      {children}
    </div>
  );
}

function TokenItem({ row, children }: { row: { mint: string; symbol: string; image: string | null }; children: ReactNode }) {
  return (
    <span className="ticker-item">
      <Link to={`/autopsy/${row.mint}`} className="flex items-center gap-1.5 hover:text-primary">
        <TokenAvatar image={row.image} mint={row.mint} symbol={row.symbol} size={18} />
        <b className="font-semibold">${row.symbol.toUpperCase()}</b>
        {children}
      </Link>
      <WatchStar mint={row.mint} symbol={row.symbol} />
    </span>
  );
}

/**
 * Footer ticker with the latest snapshot's findings: the Daily Research edition, the Zombie share, recorded
 * lifecycle moves and graded tokens to watch. Every item opens the screen behind it; stars edit My watchlist.
 * Text comes from the API or is a count; the ticker draws no conclusion of its own.
 */
export function InsightTicker() {
  const pulse = usePulse('7');
  const tokens = useTokens();
  const watchlist = useWatchlist();
  const [paused, setPaused] = useState(false);
  const data = pulse.data;
  const asOf = data?.meta.asOf ?? null;
  const watch = useMemo(() => (tokens.data?.tokens ?? [])
    .filter((row): row is TokenRow & { lens: NonNullable<TokenRow['lens']> & { grade: NonNullable<NonNullable<TokenRow['lens']>['grade']> } } => !!row.lens?.grade)
    .sort((a, b) => gradeRank[b.lens.grade] - gradeRank[a.lens.grade] || (a.trendingRank ?? 999) - (b.trendingRank ?? 999))
    .slice(0, maxWatch), [tokens.data]);
  const moves = (data?.transitions ?? []).slice(0, maxMoves);

  const groups: ReactNode[] = [];
  if (data?.research) {
    groups.push(
      <Group key="research" icon={FileText} label="Daily insight" to={`/research/${data.research.id}`} tone="text-ring">
        <Link to={`/research/${data.research.id}`} className="ticker-item max-w-[520px] truncate hover:text-primary"><span className="truncate"><Marked text={data.research.title} /></span><ArrowRight className="size-3 shrink-0" /></Link>
      </Group>,
    );
  }
  if (data?.insight.total) {
    groups.push(
      <Group key="zombie" icon={Skull} label="Zombie" to="/screener?trending=1&state=Zombie&sort=score" tone="text-zombie">
        <Link to="/screener?trending=1&state=Zombie&sort=score" className="ticker-item hover:text-primary">
          <b className="num">{count(data.insight.zombies)}</b> of <span className="num">{count(data.insight.total)}</span> trending tokens · <span className="num">{pct(data.insight.share, 1)}</span>
        </Link>
      </Group>,
    );
  }
  if (moves.length) {
    groups.push(
      <Group key="moves" icon={ArrowRight} label="State moves" to="/pulse#transitions" tone="text-primary">
        {moves.map((move) => (
          <TokenItem key={move.mint + move.at} row={move}>
            <StateBadge state={move.from} className="px-1.5 text-[10.5px]" /><ArrowRight className="size-3 text-muted-foreground" /><StateBadge state={move.to} className="px-1.5 text-[10.5px]" />
            <span className="text-[11px] text-muted-foreground">{ago(move.at)}</span>
          </TokenItem>
        ))}
      </Group>,
    );
  }
  if (watch.length) {
    groups.push(
      <Group key="watch" icon={Sparkles} label="Tokens to watch" to="/screener?trending=watch&sort=grade" tone="text-[#f5c84c]">
        {watch.map((row) => (
          <TokenItem key={row.mint} row={row}>
            <GradeChip grade={row.lens.grade} className="text-[10.5px]" />
            <StateBadge state={row.state} className="px-1.5 text-[10.5px]" />
          </TokenItem>
        ))}
      </Group>,
    );
  }

  const run = <div className="flex shrink-0 items-center">{groups}</div>;
  // Roughly constant reading speed whatever the number of items.
  const duration = `${Math.max(45, (moves.length + watch.length + 4) * 6)}s`;

  return (
    <footer aria-label="Snapshot insights" className="insight-ticker fixed inset-x-0 bottom-0 z-40 flex items-center gap-2 border-t bg-background/92 pr-2 backdrop-blur-md">
      <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer"
        title={asOf ? `Data from the CoinGecko API, snapshot ${dateTime(asOf)} UTC` : 'Data from the CoinGecko API'}
        className="ticker-source flex h-full shrink-0 items-center gap-2 border-r pr-3 pl-3 text-[11.5px] leading-tight">
        <span className="live-dot" aria-hidden="true" />
        <span>
          <span className="block font-semibold">Data by CoinGecko</span>
          <span className="hidden text-[10.5px] text-muted-foreground sm:block num">{asOf ? `Snapshot ${dateTime(asOf)} UTC` : 'Waiting for the first snapshot'}</span>
        </span>
      </a>

      <div className="ticker-viewport min-w-0 flex-1" data-paused={paused || undefined}>
        {groups.length
          ? <div className="ticker-track" style={{ ['--ticker-duration' as string]: duration }}>
              {run}
              <div className="ticker-copy flex shrink-0 items-center" aria-hidden="true" inert>{groups}</div>
            </div>
          : <p className="px-2 text-[12px] text-muted-foreground">{pulse.isPending || tokens.isPending ? 'Loading the latest snapshot…' : 'Findings appear here once a snapshot is collected.'}</p>}
      </div>

      {groups.length > 0 && (
        <button type="button" onClick={() => setPaused(!paused)} aria-pressed={paused} aria-label={paused ? 'Play the ticker' : 'Pause the ticker'}
          className="ticker-pause grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer">
          {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
        </button>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className="flex h-7 shrink-0 items-center gap-1.5 rounded-md border bg-card/70 px-2 text-[12px] hover:border-primary/40 cursor-pointer">
            <Database className="size-3.5 text-primary" /><span className="hidden md:inline">Open in Screener</span><ChevronUp className="size-3 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="end" className="w-[260px]">
          <DropdownMenuLabel>Token Screener with a preset</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild><Link to="/screener">All observed tokens</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/screener?trending=1">CoinGecko trending</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/screener?trending=watch&sort=grade"><Sparkles />Snapshot watchlist</Link></DropdownMenuItem>
          {(['Golden', 'Revival', 'Clean'] as const).map((grade) => {
            const Icon = grades[grade].icon;
            return <DropdownMenuItem key={grade} asChild><Link to={`/screener?trending=watch&grade=${grade}&sort=grade`} className="pl-6"><Icon />{grade} only</Link></DropdownMenuItem>;
          })}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild><Link to="/screener?watch=1"><Star />My watchlist <span className="ml-auto num text-muted-foreground">{watchlist.length}</span></Link></DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Link to="/screener?watch=1" aria-label={`My watchlist, ${watchlist.length} tokens`}
        className="flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-[#f5c84c]/40 bg-[#f5c84c]/10 px-2 text-[12px] font-semibold text-[#f5c84c] hover:bg-[#f5c84c]/20">
        <Star className="size-3.5 fill-current" /><span className="num">{watchlist.length}</span>
      </Link>
    </footer>
  );
}
