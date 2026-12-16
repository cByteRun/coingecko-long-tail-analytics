import { EvidencePath, findingPath } from '@/components/path';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Activity, ArrowUpRight } from 'lucide-react';
import { methodology } from '@shared/methodology';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Empty, Findings, InfoTip, Marked, StateBadge, TokenAvatar, stateColor } from '@/components/common';
import { ExternalButtons, usePoolOf } from '@/components/external';
import { useFeed } from '@/lib/api';
import { readFeedRead, useWatchlist, writeFeedRead } from '@/lib/saved';
import { ago, count, dateTime, time } from '@/lib/format';
import type { MoveEvent, MoveOutcome, MoveTally } from '@shared/types';
import { cn } from '@/lib/utils';
import { FeedMoveDetector, FeedMoveMeasures } from '@/components/feed-evidence';
import { FlowStrip, useFlowMap } from '@/components/liquidity';
import type { LiquidityFlow } from '@shared/types';
import { TokenFindingShare } from '@/screens/ShareDialog';

/** Outcome of a move at its first later read; the same chip on Lifecycle Feed and on Daily Research. */
export const outcome = {
  held: { label: 'Held', tone: 'bg-[#27e38a]/15 text-[#27e38a]', color: '#27e38a' },
  reverted: { label: 'Went back', tone: 'bg-[#ff5c7a]/15 text-[#ff5c7a]', color: '#ff5c7a' },
  onward: { label: 'Moved on', tone: 'bg-[#8b93a7]/20 text-[#c5cad6]', color: '#a78bfa' },
  pending: { label: 'Not read again yet', tone: 'bg-muted text-muted-foreground', color: '#3a4152' },
} as const;

export function OutcomeChip({ check, at, inline }: { check: MoveOutcome; at?: string | null; inline?: boolean }) {
  return (
    <span className={cn('inline-flex gap-0.5', inline ? 'items-center gap-1.5' : 'flex-col items-end')}>
      <span className={cn('rounded px-1.5 py-0.5 text-[11px] font-medium', outcome[check].tone)}>{outcome[check].label}</span>
      {at && <span className="text-[10.5px] text-muted-foreground num">read again {time(at)} UTC</span>}
    </span>
  );
}

/** A tally of outcomes as one stacked bar with its legend. Widths place API counts; no rate is computed here. */
export function OutcomeBar({ tally }: { tally: MoveTally }) {
  const total = tally.held + tally.reverted + tally.onward + tally.pending;
  if (!total) return null;
  const keys = ['held', 'reverted', 'onward', 'pending'] as const;
  return (
    <div className="grid gap-1.5">
      <div className="flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={keys.map((key) => `${outcome[key].label} ${tally[key]}`).join(', ')}>
        {keys.map((key) => tally[key] > 0 && <span key={key} style={{ width: `${(tally[key] / total) * 100}%`, background: outcome[key].color }} title={`${outcome[key].label}: ${tally[key]}`} />)}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-muted-foreground">
        {keys.map((key) => <span key={key} className="flex items-center gap-1"><span className="size-2 rounded-full" style={{ background: outcome[key].color }} />{outcome[key].label} <b className="text-foreground num">{count(tally[key])}</b></span>)}
      </div>
    </div>
  );
}

type Filter = 'trending' | 'all' | 'watch';

/**
 * One move in the feed as a tile: the token and its move on top, the recorded reason with the metrics that changed,
 * then a tag row (outcome, state now, liquidity) and the routes to the evidence. What is new since the last read is marked.
 */
function FeedRow({ item, snapshotId, now, flow }: { item: MoveEvent; snapshotId?: number; now: number; flow?: LiquidityFlow }) {
  const poolOf = usePoolOf();
  const evidence = item.moveEvidence;
  const atMove = (hash: string) => findingPath(item.mint, snapshotId, item.at, hash);
  return (
    <li className={cn('feed-tile flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-3 transition-colors hover:border-primary/40',
      item.sinceRead === 'move' && 'border-primary/50', item.sinceRead === 'outcome' && 'border-[#a78bfa]/50')}
      style={{ '--feed-state': stateColor[item.to] } as React.CSSProperties}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Link to={atMove('#move-verdict')} className="flex min-w-0 items-center gap-2.5 hover:text-primary">
          <TokenAvatar image={item.image} mint={item.mint} symbol={item.symbol} size={32} />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[15px] font-bold">{item.symbol}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-1"><StateBadge state={item.from} className="px-1.5 py-0 text-[10.5px] opacity-75" /><span className="text-muted-foreground">→</span><StateBadge state={item.to} className="px-1.5 py-0 text-[10.5px]" /></span>
          </span>
        </Link>
        <span className="flex shrink-0 flex-col items-end gap-1 text-[11px] text-muted-foreground">
          <span className="num">{ago(item.at, now)}</span>
          {item.sinceRead === 'move' && <span className="rounded border border-primary/50 px-1 text-[10px] font-semibold text-primary">New move</span>}
          {item.sinceRead === 'outcome' && <span className="rounded border border-[#a78bfa]/60 px-1 text-[10px] font-semibold text-[#c4b5fd]">New outcome</span>}
          {!item.sinceRead && item.isNew && <span className="rounded border border-primary/50 px-1 text-[10px] font-semibold text-primary">New in this snapshot</span>}
        </span>
      </div>
      <p className="text-[13px] leading-relaxed text-foreground/90"><Marked text={item.reason} /></p>
      {evidence ? <FeedMoveMeasures evidence={evidence} at={item.at} /> : (
        <div className="grid gap-1 text-xs text-muted-foreground">
          {item.changes?.filter(({ before, after }) => before !== after).slice(0, 3).map(({ label, before, after }) => (
            <p key={label}>{label} <span className="num">{before} → {after}</span></p>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-muted-foreground">Next observation</span>
        <span className={cn(item.sinceRead === 'outcome' && 'rounded-md ring-1 ring-[#a78bfa]/70 ring-offset-2 ring-offset-background')}><OutcomeChip check={item.check} at={item.checkedAt} inline /></span>
        {item.stateNow && item.stateNow !== item.to && <span className="flex items-center gap-1 text-[11px] text-muted-foreground">now <StateBadge state={item.stateNow} className="px-1.5 py-0 text-[10.5px]" /></span>}
      </div>
      {evidence && <FeedMoveDetector signals={evidence.signals} href={atMove('#token-evidence')} />}
      <div className="mt-auto grid gap-2 border-t pt-2">
        <Link to={atMove('#move-verdict')} className="inline-flex min-h-10 w-fit items-center gap-1.5 rounded-lg border border-primary/35 bg-primary/10 px-2.5 text-xs font-semibold text-primary hover:bg-primary/20">
          Read the move in Token Autopsy <ArrowUpRight aria-hidden="true" className="size-3.5" />
        </Link>
        <ExternalButtons mint={item.mint} pool={evidence?.pool ?? poolOf.get(item.mint)} branded />
        <details className="text-xs">
          <summary className="min-h-10 cursor-pointer py-2 text-muted-foreground hover:text-foreground">More evidence and sharing</summary>
          <div className="grid gap-2 pb-1">
            <EvidencePath mint={item.mint} snapshot={snapshotId} move={item.at} className="text-[11.5px]" />
            {flow && <div className="grid gap-1">
              <p className="text-[11px] text-muted-foreground">Latest Liquidity Flow</p>
              <FlowStrip flow={flow} />
            </div>}
            <div className="flex flex-wrap gap-2">
              <TokenFindingShare label="Share move" topic="move-metrics" mint={item.mint} symbol={item.symbol} snapshotId={snapshotId} move={item.at} />
              <TokenFindingShare label="Share trading" topic="move-trading" mint={item.mint} symbol={item.symbol} snapshotId={snapshotId} move={item.at} />
              {flow?.reserveNow != null && flow.reserveNow > 0 && <TokenFindingShare label="Pool depth" topic="depth"
                mint={item.mint} symbol={item.symbol} snapshotId={snapshotId} move={item.at} />}
            </div>
          </div>
        </details>
      </div>
    </li>
  );
}

/**
 * Lifecycle Feed (its own screen, /feed): what is new since the reader's last read first, then every move of the
 * window with why and what the next snapshot showed. Every sentence comes from the API. The last read is the newest
 * snapshot this browser showed; it stays in the browser and is sent only to ask what is new since.
 */
export function LifecycleFeed() {
  const watch = useWatchlist();
  const [params, setParams] = useSearchParams();
  const scope = params.get('scope');
  const filter: Filter = scope === 'watch' || scope === 'all' ? scope : 'trending';
  const setFilter = (next: Filter) => setParams((current) => {
    const updated = new URLSearchParams(current);
    if (next === 'trending') updated.delete('scope');
    else updated.set('scope', next);
    return updated;
  }, { preventScrollReset: true });
  // Read once per visit, so the block keeps answering "since my last visit" while new snapshots arrive.
  const [readAt] = useState(readFeedRead);
  const { data: loaded, error, isLoading } = useFeed(filter === 'trending' ? 'trending' : 'all', filter === 'watch' ? watch : undefined, readAt);
  const data = filter === 'watch' && !watch.length ? undefined : loaded;
  const seen = data?.snapshot?.at;
  useEffect(() => { if (seen) writeFeedRead(seen); }, [seen]);
  const items = data?.items ?? [];
  const flows = useFlowMap();
  const fresh = data?.sinceRead;
  // Ages read against the clock, like the shell's snapshot age, so both say the same.
  const now = Date.now();
  return (
    <Card id="lifecycle-feed" className="min-w-0 scroll-mt-20 p-4 sm:p-5">
      <CardHeader className="flex-col items-start gap-2 p-0 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-[18px]"><Activity className="size-5 text-primary" /> Lifecycle Feed <InfoTip>What is new since your last read comes first: moves recorded after it and earlier moves read again after it. Below, each move between classified states in the last {methodology.feed.hours}h, newest first, with the reason recorded at the move and what the token's next snapshot showed: held, went back to the state it left, or moved on. Your last read stays in this browser.</InfoTip></CardTitle>
          <CardDescription>What is new for me since my last read, and did earlier moves hold?</CardDescription>
        </div>
        <div role="tablist" aria-label="Feed scope" className="flex w-full flex-wrap gap-2 rounded-lg border p-1 text-[12.5px] sm:w-auto sm:flex-nowrap">
          {([['watch', 'My Watchlist'], ['trending', 'CoinGecko trending'], ['all', 'All observed']] as [Filter, string][]).map(([key, label]) => (
            <button key={key} role="tab" aria-selected={filter === key} onClick={() => setFilter(key)}
              className={cn('rounded-md px-2.5 py-1', filter === key ? 'bg-primary/15 font-semibold text-primary' : 'text-muted-foreground hover:text-foreground')}>{label}{key === 'watch' && watch.length ? ` · ${watch.length}` : ''}</button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="mt-3 grid gap-3 p-0">
        {isLoading && <p className="text-[12.5px] text-muted-foreground">Loading the newest moves…</p>}
        {error && <Empty className="h-[120px]">{(error as Error).message}</Empty>}
        {filter === 'watch' && !watch.length && <Empty className="h-[120px]">Add tokens to your Watchlist from Token Screener or Token Autopsy.</Empty>}

        {fresh && (
          <section id="feed-since-read" aria-labelledby="since-read" className="grid gap-2.5 rounded-xl border border-primary/35 bg-primary/[0.04] p-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id="since-read" className="text-[15px] font-semibold">Since your last read <span className="font-normal text-muted-foreground num">· {dateTime(fresh.readAt)} UTC</span></h3>
              <span className="flex flex-wrap gap-x-4 text-[12px] text-muted-foreground">
                <span>New moves <b className="text-foreground num">{count(fresh.added)}</b></span>
                <span>New outcomes <b className="text-foreground num">{count(fresh.outcomes.held + fresh.outcomes.reverted + fresh.outcomes.onward)}</b></span>
              </span>
            </div>
            {fresh.text && <Findings lines={[fresh.text]} kinds={['change']} />}
            {fresh.outcomes.held + fresh.outcomes.reverted + fresh.outcomes.onward > 0 && <OutcomeBar tally={fresh.outcomes} />}
            {fresh.items.length > 0 && <ol className="grid gap-2.5 md:grid-cols-2 min-[1500px]:grid-cols-3">{fresh.items.map((item) => <FeedRow key={`${item.mint}|${item.at}`} item={item} snapshotId={data?.meta.snapshotId} now={now} flow={flows.get(item.mint)} />)}</ol>}
          </section>
        )}

        {data && (
          <div id="feed-all-moves" className="grid gap-2">
            <h3 className="mt-1 text-[13px] font-semibold text-muted-foreground">All moves · last {methodology.feed.hours}h</h3>
            <Findings lines={data.text} kinds={['finding', 'change']} />
          </div>
        )}
        {data?.snapshot && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border bg-background/45 px-3 py-2 text-[12px]">
            <span className="flex items-center gap-1.5 font-semibold"><span className="live-dot" aria-hidden="true" />Snapshot {time(data.snapshot.at)} UTC</span>
            <span className="text-muted-foreground">New moves <b className="text-foreground num">{count(data.snapshot.added)}</b></span>
            <span className="text-muted-foreground">Read again <b className="text-foreground num">{count(data.snapshot.reread.held + data.snapshot.reread.reverted + data.snapshot.reread.onward)}</b></span>
            {data.snapshot.previous && <span className="text-muted-foreground">Previous snapshot {time(data.snapshot.previous)} UTC</span>}
            <span className="ml-auto text-muted-foreground">Showing {count(items.length)} newest</span>
          </div>
        )}
        {data && !items.length && <Empty className="h-[120px]">{filter === 'watch' ? 'No token on your Watchlist moved in this window.' : 'No move in this window.'}</Empty>}
        <ol className="grid gap-2.5 md:grid-cols-2 min-[1500px]:grid-cols-3">
          {items.map((item) => <FeedRow key={`${item.mint}|${item.at}`} item={item} snapshotId={data?.meta.snapshotId} now={now} flow={flows.get(item.mint)} />)}
        </ol>
      </CardContent>
    </Card>
  );
}
