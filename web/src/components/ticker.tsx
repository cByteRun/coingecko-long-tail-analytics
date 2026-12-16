import { CoinGeckoAttribution } from './coingecko-attribution';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronUp, Crown, Database, FileText, Pause, Play, Skull, Sparkles, Star } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useLiquidity, usePulse, useTokenIndex } from '@/lib/api';
import { methodology } from '@shared/methodology';
import { FlowBadge, LpChip } from './liquidity';
import { GoldenStageChip } from './golden-stage';
import { ago, count, dateTime, pct } from '@/lib/format';
import { toggleWatch, useWatchlist } from '@/lib/saved';
import { cn } from '@/lib/utils';
import { Marked, StateBadge, TokenAvatar } from './common';
import { GradeChip, grades } from './watch';
import { findingPath } from './path';

const maxMoves = 8;

/** Star that adds a token to the personal watchlist, or removes it. */
export function WatchStar({ mint, symbol }: { mint: string; symbol: string }) {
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

function TokenItem({ row, children, to = findingPath(row.mint) }: { row: { mint: string; symbol: string; image: string | null }; children: ReactNode; to?: string }) {
  return (
    <span className="ticker-item">
      <Link to={to} className="flex min-h-full items-center gap-1.5 hover:text-primary">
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
  const [paused, setPaused] = useState(false);
  const pulse = usePulse('7');
  const watchlist = useWatchlist();
  const data = pulse.data;
  const asOf = data?.meta.asOf ?? null;
  const watch = data?.watch?.ticker ?? [];
  const moves = (data?.transitions ?? []).slice(0, maxMoves);
  const flow = useLiquidity().data;
  const index = useTokenIndex().data;
  const tokens = index?.tokens ?? [];
  // Golden first, then setups waiting for the next snapshot, largest reserve first.
  const golden = tokens.filter((row) => row.state === 'Golden' || row.golden?.stage === 'setup')
    .sort((a, b) => Number(b.state === 'Golden') - Number(a.state === 'Golden') || (b.metrics.reserveUsd ?? 0) - (a.metrics.reserveUsd ?? 0)).slice(0, 6);
  const inflow = (flow?.inflow ?? []).slice(0, 5);
  // The reader's own watched tokens first: their flow, state and how many wallets trade them.
  const watched = tokens.filter((row) => watchlist.includes(row.mint))
    .sort((a, b) => Math.abs(b.liquidity?.change ?? 0) - Math.abs(a.liquidity?.change ?? 0)).slice(0, 6);
  const outflow = [...(flow?.removed ?? []), ...(flow?.outflow ?? [])].filter((row, index, all) => all.findIndex((r) => r.mint === row.mint) === index).slice(0, 5);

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
      <Group key="moves" icon={ArrowRight} label="State moves" to="/feed" tone="text-primary">
        {moves.map((move) => (
          <TokenItem key={move.mint + move.at} row={move} to={findingPath(move.mint, data?.meta.snapshotId, move.at, '#move-verdict')}>
            <StateBadge state={move.from} className="px-1.5 text-[10.5px]" /><ArrowRight className="size-3 text-muted-foreground" /><StateBadge state={move.to} className="px-1.5 text-[10.5px]" />
            <span className="text-[11px] text-muted-foreground">{ago(move.at)}</span>
          </TokenItem>
        ))}
      </Group>,
    );
  }
  if (watched.length) {
    groups.push(
      <Group key="mine" icon={Star} label="Your watchlist" to="/watchlist" tone="text-[#f5c84c]">
        {watched.map((row) => (
          <TokenItem key={row.mint} row={row}>
            <StateBadge state={row.state} className="px-1.5 text-[10.5px]" />
            {row.liquidity && row.liquidity.level !== 'Unknown' && <FlowBadge flow={row.liquidity} className="text-[10.5px]" />}
            <LpChip lp={row.liquidity?.lp ?? null} className="text-[10.5px]" />
            <span className="text-[11px] text-muted-foreground num">{count(row.metrics.wallets.h24)} wallets</span>
          </TokenItem>
        ))}
      </Group>,
    );
  }
  if (golden.length) {
    groups.push(
      <Group key="golden" icon={Crown} label="Golden" to="/screener?state=Golden&sort=golden" tone="text-golden">
        {golden.map((row) => (
          <TokenItem key={row.mint} row={row}>
            {row.golden ? <GoldenStageChip golden={row.golden} /> : <StateBadge state={row.state} className="px-1.5 text-[10.5px]" />}
            {row.liquidity && row.liquidity.level !== 'Unknown' && <FlowBadge flow={row.liquidity} className="text-[10.5px]" />}
          </TokenItem>
        ))}
      </Group>,
    );
  }
  if (inflow.length) {
    groups.push(
      <Group key="inflow" icon={ArrowUpRight} label={`Liquidity entering · ${methodology.liquidityFlow.hours}h`} to="/screener?flow=Inflow&sort=flow" tone="text-inflow">
        {inflow.map((row) => (
          <TokenItem key={row.mint} row={row}>
            <FlowBadge flow={row.flow} className="text-[10.5px]" /><StateBadge state={row.state} className="px-1.5 text-[10.5px]" />
            {row.wallets24h != null && <span className="text-[11px] text-muted-foreground num">{count(row.wallets24h)} wallets</span>}
          </TokenItem>
        ))}
      </Group>,
    );
  }
  if (outflow.length) {
    groups.push(
      <Group key="outflow" icon={ArrowDownRight} label={`Liquidity leaving · ${methodology.liquidityFlow.hours}h`} to="/screener?flow=Outflow&sort=outflow" tone="text-outflow">
        {outflow.map((row) => (
          <TokenItem key={row.mint} row={row}>
            <FlowBadge flow={row.flow} className="text-[10.5px]" /><LpChip lp={row.flow.lp} className="text-[10.5px]" /><StateBadge state={row.state} className="px-1.5 text-[10.5px]" />
            {row.wallets24h != null && <span className="text-[11px] text-muted-foreground num">{count(row.wallets24h)} wallets</span>}
          </TokenItem>
        ))}
      </Group>,
    );
  }
  if (watch.length) {
    groups.push(
      <Group key="watch" icon={Sparkles} label="Latest snapshot · Tokens to watch" to="/screener?trending=watch&sort=grade" tone="text-[#f5c84c]">
        {watch.map((row) => (
          <TokenItem key={row.mint} row={row}>
            <GradeChip grade={row.grade} className="text-[10.5px]" />
            <StateBadge state={row.state} className="px-1.5 text-[10.5px]" />
          </TokenItem>
        ))}
      </Group>,
    );
  }

  const move = moves[0];
  const mobileItems = [
    ...watched.slice(0, 2).map((row) => (
      <TokenItem key={`saved-${row.mint}`} row={row} to={findingPath(row.mint, index?.snapshotId, null, row.liquidity && row.liquidity.level !== 'Unknown' ? '#liquidity-flow' : '')}>
        <StateBadge state={row.state} />
        {row.liquidity && row.liquidity.level !== 'Unknown' && <><FlowBadge flow={row.liquidity} /><span>{methodology.liquidityFlow.hours}h</span></>}
      </TokenItem>
    )),
    ...[flow?.outflow[0] ?? outflow[0], inflow[0]].filter((row) => row != null).map((row) => (
      <TokenItem key={`flow-${row.mint}`} row={row} to={findingPath(row.mint, flow?.snapshotId, null, '#liquidity-flow')}>
        <FlowBadge flow={row.flow} /><span>{flow?.hours}h</span>
        <LpChip lp={row.flow.lp} />
      </TokenItem>
    )),
    ...(move ? [
      <TokenItem key="move" row={move} to={findingPath(move.mint, data?.meta.snapshotId, move.at, '#move-verdict')}>
        <StateBadge state={move.from} /><ArrowRight aria-label="to" className="size-3" /><StateBadge state={move.to} />
      </TokenItem>,
    ] : []),
  ];
  const run = <div className="flex shrink-0 items-center">{groups}</div>;
  // Roughly constant reading speed whatever the number of items.
  const duration = `${Math.max(45, (moves.length + watch.length + golden.length + inflow.length + outflow.length + watched.length + 4) * 6)}s`;

  return (
    <footer aria-label="Snapshot insights" className="insight-ticker fixed inset-x-0 bottom-0 z-40 flex items-center gap-2 border-t bg-background/95 pr-2 max-sm:pr-1">
      <CoinGeckoAttribution
        snapshot={asOf ? `Snapshot ${dateTime(asOf)} UTC` : 'Waiting for the first snapshot'}
        className="ticker-source hidden sm:inline-flex h-full border-r px-3 text-[11.5px] leading-tight"
      />

      <div className="mobile-ticker flex h-full min-w-0 flex-1 items-center gap-1 sm:hidden">
        <CoinGeckoAttribution compact className="h-full px-2" />
        <div className="ticker-viewport min-w-0 flex-1" data-paused={paused}>
          {mobileItems.length > 0 ? (
            <div className="ticker-track" style={{ ['--ticker-duration' as string]: `${mobileItems.length * 6}s` }}>
              <div className="flex shrink-0">{mobileItems}</div>
              <div className="ticker-copy flex shrink-0" aria-hidden="true" inert>{mobileItems}</div>
            </div>
          ) : <p className="truncate text-xs text-muted-foreground">{pulse.isPending ? 'Loading snapshot…' : 'No recent moves or flows'}</p>}
        </div>
        {mobileItems.length > 0 && <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? 'Resume ticker' : 'Pause ticker'} className="ticker-pause grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent">
          {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
        </button>}
      </div>

      <div className="ticker-viewport hidden min-w-0 flex-1 sm:block">
        {groups.length
          ? <div className="ticker-track" style={{ ['--ticker-duration' as string]: duration }}>
              {run}
              <div className="ticker-copy flex shrink-0 items-center" aria-hidden="true" inert>{groups}</div>
            </div>
          : <p className="px-2 text-[12px] text-muted-foreground">{pulse.isPending ? 'Loading the latest snapshot…' : 'Findings appear here once a snapshot is collected.'}</p>}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className="hidden sm:flex h-7 shrink-0 items-center gap-1.5 rounded-md border bg-card/70 px-2 text-[12px] hover:border-primary/40 cursor-pointer">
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
          <DropdownMenuItem asChild><Link to="/watchlist"><Star />My watchlist <span className="ml-auto num text-muted-foreground">{watchlist.length}</span></Link></DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Link to="/watchlist" aria-label={`My watchlist, ${watchlist.length} tokens`}
        className="hidden sm:flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-[#f5c84c]/40 bg-[#f5c84c]/10 px-2 text-[12px] font-semibold text-[#f5c84c] hover:bg-[#f5c84c]/20">
        <Star className="size-3.5 fill-current" /><span className="num">{watchlist.length}</span>
      </Link>
    </footer>
  );
}
