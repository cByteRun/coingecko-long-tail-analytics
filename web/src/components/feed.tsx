import { EvidencePath } from '@/components/path';
import { useState } from 'react';
import { Link } from 'react-router';
import { Activity } from 'lucide-react';
import { methodology } from '@shared/methodology';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Empty, Findings, InfoTip, Marked, StateBadge, TokenAvatar, stateColor } from '@/components/common';
import { useFeed } from '@/lib/api';
import { useWatchlist } from '@/lib/saved';
import { ago, dateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

const outcome = {
  held: { label: 'Held', tone: 'bg-[#27e38a]/15 text-[#27e38a]' },
  reverted: { label: 'Went back', tone: 'bg-[#ff5c7a]/15 text-[#ff5c7a]' },
  onward: { label: 'Moved on', tone: 'bg-[#8b93a7]/20 text-[#c5cad6]' },
  pending: { label: 'Not read again yet', tone: 'bg-muted text-muted-foreground' },
} as const;

type Filter = 'trending' | 'all' | 'watch';

/** Lifecycle Feed (its own screen, /feed): what moved, why, and what the next snapshot showed. Every sentence comes from the API. */
export function LifecycleFeed() {
  const [filter, setFilter] = useState<Filter>('trending');
  const watch = useWatchlist();
  const { data: loaded, error, isLoading } = useFeed(filter === 'trending' ? 'trending' : 'all', filter === 'watch' ? watch : undefined);
  const data = filter === 'watch' && !watch.length ? undefined : loaded;
  const items = data?.items ?? [];
  // Ages read against the clock, like the shell's snapshot age, so both say the same.
  const now = Date.now();
  return (
    <Card id="lifecycle-feed" className="min-w-0 scroll-mt-20 p-4 sm:p-5">
      <CardHeader className="flex-col items-start gap-2 p-0 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-[18px]"><Activity className="size-5 text-primary" /> Lifecycle Feed <InfoTip>Each move between classified states in the last {methodology.feed.hours}h, newest first, with the reason recorded at the move and what the token's next snapshot showed: held, went back to the state it left, or moved on. The same transitions feed the State Transition Matrix and the share card.</InfoTip></CardTitle>
          <CardDescription>What changed, why, and did it hold?{data?.since ? ` Since ${dateTime(data.since)} UTC.` : ''}</CardDescription>
        </div>
        <div role="tablist" aria-label="Feed scope" className="flex gap-1 rounded-lg border p-0.5 text-[12.5px]">
          {([['trending', 'CoinGecko trending'], ['all', 'All observed'], ['watch', 'My Watchlist']] as [Filter, string][]).map(([key, label]) => (
            <button key={key} role="tab" aria-selected={filter === key} onClick={() => setFilter(key)}
              className={cn('rounded-md px-2.5 py-1', filter === key ? 'bg-primary/15 font-semibold text-primary' : 'text-muted-foreground hover:text-foreground')}>{label}</button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="mt-3 grid gap-3 p-0">
        {data && <Findings lines={data.text} />}
        {isLoading && <p className="text-[12.5px] text-muted-foreground">Loading the newest moves…</p>}
        {error && <Empty className="h-[120px]">{(error as Error).message}</Empty>}
        {(data || (filter === 'watch' && !watch.length)) && !items.length && <Empty className="h-[120px]">{filter === 'watch' ? (watch.length ? 'No token on your Watchlist moved in this window.' : 'Add tokens to your Watchlist from Token Screener or Token Autopsy.') : 'No move in this window.'}</Empty>}
        <ol className="grid gap-2">
          {items.map((item) => (
            <li key={`${item.mint}|${item.at}`} className="grid gap-1.5 rounded-lg border bg-background/50 px-3 py-2.5 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_auto] sm:items-start sm:gap-3">
              <Link to={`/autopsy/${item.mint}#state-durability`} className="flex min-w-0 items-center gap-2 hover:text-primary">
                <TokenAvatar image={item.image} mint={item.mint} symbol={item.symbol} size={26} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{item.symbol}</span>
                  <span className="flex items-center gap-1 text-[11.5px] text-muted-foreground">
                    <span className="size-2 rounded-full" style={{ background: stateColor[item.from] }} />{item.from} → <span className="size-2 rounded-full" style={{ background: stateColor[item.to] }} />{item.to}
                  </span>
                </span>
              </Link>
              <EvidencePath mint={item.mint} className="sm:col-start-1 sm:row-start-2" />
              <div className="min-w-0 text-[12.5px] leading-snug text-foreground/85">
                <Marked text={item.reason} />
                {item.changes && item.changes.length > 0 && (
                  <p className="mt-1 flex flex-wrap gap-x-3 text-[11.5px] text-muted-foreground num">
                    {item.changes.filter((pair) => pair.before !== pair.after).slice(0, 3).map((pair) => <span key={pair.label}>{pair.label}: {pair.before} → {pair.after}</span>)}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 sm:flex-col sm:items-end">
                <span className="text-[11px] text-muted-foreground">{ago(item.at, now)}</span>
                <span className={cn('rounded px-1.5 py-0.5 text-[11px] font-medium', outcome[item.check].tone)}>{outcome[item.check].label}</span>
                {item.stateNow && item.stateNow !== item.to && <span className="flex items-center gap-1 text-[11px] text-muted-foreground">now <StateBadge state={item.stateNow} /></span>}
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
