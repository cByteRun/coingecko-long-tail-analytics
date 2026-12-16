import { Link } from 'react-router';
import { Droplets, FileText, LayoutGrid } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { screenQuestion, Attribution, PageHeader } from '@/components/common';
import { LifecycleFeed } from '@/components/feed';
import { useFeed, useLiquidity } from '@/lib/api';
import { FeedLanes } from '@/components/lanes';
import { MarketFindingShare } from './ShareDialog';

/**
 * Lifecycle Feed as its own screen: every move between classified states in the last day, newest first, with the
 * reason recorded at the move and what the token's next snapshot showed. It follows the newest snapshot, like the shell.
 */
export function Feed() {
  const { data } = useFeed('trending');
  const liquidity = useLiquidity().data;
  return (
    <div className="flex flex-col gap-3">
      <PageHeader question={screenQuestion.feed} art={{ from: 'Snapshots', to: 'Moves' }} title="Lifecycle Feed" description="Every move between lifecycle states in the last day: the reason it was recorded and whether the next snapshot held it."
        jump={{ to: '#lifecycle-feed', label: 'See the moves' }}>
        <Button variant="outline" asChild><Link to="/pulse#transition-matrix"><LayoutGrid /> State Transition Matrix</Link></Button>
        <Button variant="outline" asChild><Link to="/pulse#liquidity-map"><Droplets /> Liquidity map</Link></Button>
        <Button variant="outline" asChild><Link to="/research"><FileText /> Daily Research</Link></Button>
      </PageHeader>
      {liquidity?.read ? <section id="feed-pool-context" className="panel flex flex-wrap items-center justify-between gap-2 px-4 py-3" aria-labelledby="feed-pool-context-title">
        <div>
          <h2 id="feed-pool-context-title" className="text-sm font-semibold">Market context for these moves</h2>
          <p className="text-xs text-muted-foreground">Reserve changes across observed Solana pools · {liquidity.hours}h window</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(liquidity.leaders.added || liquidity.leaders.lost) && <MarketFindingShare topic="leaders" snapshotId={liquidity.snapshotId} label="Share liquidity leaders" />}
          {liquidity.byDex.some((venue) => venue.before > 0) && <MarketFindingShare topic="venues" snapshotId={liquidity.snapshotId} label="Share DEX reserve change" />}
        </div>
      </section> : null}
      <FeedLanes id="feed-lanes" />
      <LifecycleFeed />
      {data?.meta.asOf && <Attribution asOf={data.meta.asOf} />}
    </div>
  );
}
