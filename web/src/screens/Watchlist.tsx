import { Link } from 'react-router';
import { Activity, AlertTriangle, ArrowUpRight, Search, Star } from 'lucide-react';
import { Attribution, InfoTip, Marked, PageHeader, StateBadge, screenQuestion } from '@/components/common';
import { ExternalIcons } from '@/components/external';
import { FlowCell } from '@/components/liquidity';
import { WatchStar } from '@/components/ticker';
import { TradingEvidence, exitTone, goldenStageLabel } from '@/components/trading-evidence';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { GradedAvatar } from '@/components/watch';
import { useTokens } from '@/lib/api';
import { ago, pct, usd } from '@/lib/format';
import { useWatchlist } from '@/lib/saved';
import { cn } from '@/lib/utils';
import { methodology } from '@shared/methodology';

import { watchlistRead } from '@shared/watchlist';

/**
 * Watchlist check: the tokens saved in this browser, read from the snapshot every screen uses. Needs no address and
 * sends none: the watchlist never leaves the browser. Each reason is the stored server text for the token's state.
 */
function WatchlistCheck() {
  const watch = useWatchlist();
  const tokens = useTokens(undefined, undefined, undefined, watch.length > 0);
  if (!watch.length) {
    return (
      <Card id="watchlist-check"><CardHeader className="flex-col items-start gap-0"><CardTitle className="flex items-center gap-2"><Star className="size-4 text-primary" /> Your watchlist</CardTitle>
        <CardDescription>Star tokens in Token Screener or Token Autopsy and this check reads them from every new snapshot: state, last move and a {usd(methodology.positionProbeUsd)} position against the pool.</CardDescription></CardHeader>
        <CardContent className="mt-2"><Link to="/screener" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">Open Token Screener <ArrowUpRight className="size-3.5" /></Link></CardContent>
      </Card>
    );
  }
  const { rows, flagged, total, missing } = watchlistRead(watch, tokens.data?.tokens ?? []);
  return (
    <Card id="watchlist-check" className="scroll-mt-16">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle className="flex items-center gap-2"><Star className="size-4 text-primary" /> Your watchlist
          <InfoTip>Tokens saved in this browser, read from the latest snapshot. Flagged: Zombie, Declining or Dormant, liquidity Outflow or LP removed, or a {usd(methodology.positionProbeUsd)} position at Low Exit Capacity (above {pct(methodology.exit.medium, 0)} of the main pool reserve). This screen matches saved mints locally against the snapshot.</InfoTip></CardTitle>
        <CardDescription>{tokens.isLoading ? 'Reading the snapshot…' : tokens.isError && !tokens.data ? 'Snapshot unavailable' : `${rows.length} of ${total} watched tokens in the snapshot · ${flagged.size} flagged`}</CardDescription>
      </CardHeader>
      <CardContent className="mt-2">
        {tokens.isError && <p role="alert" className="text-sm text-muted-foreground">Could not refresh the snapshot. <button type="button" className="font-semibold text-primary hover:underline" onClick={() => void tokens.refetch()}>Retry</button></p>}
        {rows.length > 0 && (
          <Table>
            <TableHeader><TableRow><TableHead>Token</TableHead><TableHead>State</TableHead><TableHead>Trading evidence</TableHead><TableHead>Last move</TableHead><TableHead>Liquidity flow ({methodology.liquidityFlow.hours}h)</TableHead><TableHead>{usd(methodology.positionProbeUsd)} Exit · estimate by reserve</TableHead><TableHead className="min-w-[260px]">Why this state</TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.mint} className={cn(flagged.has(row.mint) && 'bg-zombie/[0.05]')}>
                  <TableCell><Link to={`/autopsy/${row.mint}`} className="flex items-center gap-2 font-semibold hover:text-primary">
                    {flagged.has(row.mint) ? <AlertTriangle className="size-3.5 shrink-0 text-zombie" aria-label="Flagged" /> : <span className="size-3.5 shrink-0" />}
                    <GradedAvatar image={row.image} symbol={row.symbol} mint={row.mint} grade={row.lens?.grade ?? (row.state === 'Golden' ? 'Golden' : null)} size={26} />${row.symbol.toUpperCase()}</Link><div className="ml-[22px] mt-1 flex items-center gap-1"><ExternalIcons mint={row.mint} pool={row.pool} /><WatchStar mint={row.mint} symbol={row.symbol} /></div></TableCell>
                  <TableCell><span className="flex flex-wrap items-center gap-1"><StateBadge state={row.state} icon />{row.golden && row.golden.stage !== 'confirmed' && <span className="rounded-md border border-golden/40 bg-golden/10 px-1.5 py-[1px] text-[10.5px] font-semibold text-golden">{goldenStageLabel[row.golden.stage]}</span>}</span></TableCell>
                  <TableCell><TradingEvidence mint={row.mint} score={row.score} signals={row.read?.visual.signals?.items ?? []}
                    entries={row.metrics.golden?.complete && row.golden?.entries ? {
                      of: row.golden.entries.of, held: row.golden.entries.held, read: row.metrics.golden.read, at: row.metrics.golden.readAt,
                    } : undefined} /></TableCell>
                  <TableCell className="text-[12.5px] text-muted-foreground">{row.previousState && row.changedAt ? <>{row.previousState} → {row.state} · {ago(row.changedAt)}</> : 'No recorded move'}</TableCell>
                  <TableCell><FlowCell flow={row.liquidity} showEntries={false} /></TableCell>
                  <TableCell>{row.probe ? <span className={cn('rounded-full border px-2 py-0.5 text-[12px] font-semibold', exitTone[row.probe.level])}>{row.probe.level}</span> : '—'}</TableCell>
                  <TableCell className="whitespace-normal text-[12.5px] leading-snug"><Marked text={row.reason} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {missing > 0 && tokens.data && <p className="mt-2 text-[12px] text-muted-foreground">{missing} watched {missing === 1 ? 'token is' : 'tokens are'} not in the latest snapshot.</p>}
        {tokens.data?.meta.asOf && <Attribution asOf={tokens.data.meta.asOf} />}
      </CardContent>
    </Card>
  );
}

export function Watchlist() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="My Watchlist" question={screenQuestion.watchlist} art={{ from: 'Saved tokens', to: 'Lifecycle moves' }}
        description="Review saved Solana tokens for lifecycle moves, liquidity outflow and Low Exit Capacity.">
        <Button variant="outline" asChild><Link to="/feed?scope=watch"><Activity /> Watchlist moves</Link></Button>
        <Button variant="outline" asChild><Link to="/screener"><Search /> Browse tokens</Link></Button>
      </PageHeader>
      <WatchlistCheck />
    </div>
  );
}
