import { Link } from 'react-router';
import { ArrowRight, CalendarCheck, TrendingDown, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import type { CompactTokenIndexRow } from '@shared/types';
import { methodology } from '@shared/methodology';
import { StateBadge, TokenAvatar, stateColor } from '@/components/common';
import { ExternalIcons } from '@/components/external';
import { FlowBadge, LpChip } from '@/components/liquidity';
import { useTokenIndex } from '@/lib/api';
import { count } from '@/lib/format';
import { cn } from '@/lib/utils';
import { TokenFindingShare } from '@/screens/ShareDialog';
import type { TokenShareTopic } from '@shared/share';

type Row = CompactTokenIndexRow;

/**
 * Three lanes over the newest snapshot, each a filter of server-labeled rows with its rule in the title: where large
 * entries of a Golden read still hold, which active states have held longest, and which active tokens are losing
 * liquidity. Interface copy only: the labels inside each row come from the API.
 */
function Lane({ title, rule, icon: Icon, tone, rows, empty, more, render, snapshotId, topic, shareLabel }: {
  title: string; rule: string; icon: typeof Users; tone: string; rows: Row[]; empty: string; more: string; render: (row: Row) => ReactNode;
  snapshotId?: number; topic: TokenShareTopic; shareLabel: string;
}) {
  return (
    <section className="flex min-w-0 flex-col rounded-xl border bg-card p-3">
      <h3 className={cn('flex items-center gap-2 text-[14px] font-semibold', tone)}><Icon className="size-4" />{title}</h3>
      <p className="mt-0.5 text-[11.5px] text-muted-foreground">{rule}</p>
      {rows.length === 0 ? <p className="mt-3 flex-1 rounded-lg border border-dashed px-3 py-4 text-center text-[12px] text-muted-foreground">{empty}</p>
        : <ul className="mt-2.5 grid flex-1 content-start gap-1.5">{rows.map((row) => (
          <li key={row.mint} className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg border bg-background/50 pr-1.5 hover:border-primary/50" style={{ borderLeft: `3px solid ${stateColor[row.state]}` }}>
            <Link to={`/autopsy/${row.mint}`} className="flex min-w-0 flex-1 basis-48 flex-wrap items-center gap-2 px-2 py-1.5 sm:basis-auto sm:flex-nowrap">
              <TokenAvatar image={row.image} mint={row.mint} symbol={row.symbol} size={24} />
              <span className="min-w-0 flex-1"><span className="flex items-center gap-1.5"><span className="truncate text-[13px] font-semibold">{row.symbol.toUpperCase()}</span><StateBadge state={row.state} className="px-1.5 py-0 text-[10.5px]" /></span></span>
              <span className="flex shrink-0 flex-col items-end gap-0.5 text-[11px]">{render(row)}</span>
            </Link>
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              <ExternalIcons mint={row.mint} pool={row.pool} />
              {(topic !== 'liquidity' || row.liquidity?.level !== 'Unknown') &&
                <TokenFindingShare compact mint={row.mint} symbol={row.symbol} snapshotId={snapshotId} topic={topic} label={`Share ${row.symbol} ${shareLabel}`} />}
            </div>
          </li>
        ))}</ul>}
      <Link to={more} className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline">Open in Token Screener <ArrowRight className="size-3" /></Link>
    </section>
  );
}

export function FeedLanes({ id, className }: { id?: string; className?: string }) {
  const { data } = useTokenIndex();
  if (!data?.meta.asOf) return null;
  const rows = data.tokens;
  const limit = 5;
  const entries = rows.filter((row) => (row.golden?.entries?.held ?? 0) > 0)
    .sort((a, b) => b.golden!.entries!.held - a.golden!.entries!.held || (b.metrics.reserveUsd ?? 0) - (a.metrics.reserveUsd ?? 0)).slice(0, limit);
  const settled = rows.filter((row) => row.durability === 'Settled' && (row.state === 'Golden' || row.state === 'Alive' || row.state === 'Reviving'))
    .sort((a, b) => (b.held?.snapshots ?? 0) - (a.held?.snapshots ?? 0)).slice(0, limit);
  const losing = rows.filter((row) => (row.state === 'Golden' || row.state === 'Alive' || row.state === 'Reviving' || row.state === 'Declining')
    && (row.liquidity?.level === 'Outflow' || row.liquidity?.lp === 'removed'))
    .sort((a, b) => (a.liquidity!.change ?? 0) - (b.liquidity!.change ?? 0)).slice(0, limit);
  return (
    <div id={id} className={cn('grid gap-3 lg:grid-cols-3', className)} aria-label="Lanes of the newest snapshot">
      <Lane title="Where large entries hold" icon={Users} tone="text-golden" rows={entries} snapshotId={data.snapshotId} topic="golden" shareLabel="Golden checks"
        rule={`Wallets that each bought ≥ ${(methodology.golden.entryShare * 100).toFixed(1)}% of the reserve in ${methodology.golden.flowHours}h and kept ≥ ${Math.round(methodology.golden.holdConviction * 100)}% (Golden read)`}
        empty="No Golden read with a holding large entry in this snapshot." more="/screener?golden=candidate&sort=golden"
        render={(row) => <><span className="font-semibold text-golden num">{row.golden!.entries!.held}/{row.golden!.entries!.of} hold</span>{row.liquidity && <FlowBadge flow={row.liquidity} />}</>} />
      <Lane title="Active states that held longest" icon={CalendarCheck} tone="text-alive" rows={settled} snapshotId={data.snapshotId} topic="durability" shareLabel="state durability"
        rule={`Settled: kept through ≥ ${methodology.durability.settledSnapshots} later snapshots and ${methodology.durability.settledHours}h`}
        empty="No Settled active state in this snapshot." more="/screener?sort=held"
        render={(row) => <><span className="font-semibold num">kept {count(row.held?.snapshots ?? 0)} snapshots</span>{row.liquidity && row.liquidity.level !== 'Unknown' && <FlowBadge flow={row.liquidity} />}</>} />
      <Lane title="Active tokens losing liquidity" icon={TrendingDown} tone="text-outflow" rows={losing} snapshotId={data.snapshotId} topic="liquidity" shareLabel="reserve change"
        rule={`Alive, Golden, Reviving or Declining with Outflow over ${methodology.liquidityFlow.hours}h, or LP removed`}
        empty="No active token lost liquidity in this window." more="/screener?flow=Outflow&sort=outflow"
        render={(row) => <><FlowBadge flow={row.liquidity!} /><LpChip lp={row.liquidity!.lp} /></>} />
    </div>
  );
}
