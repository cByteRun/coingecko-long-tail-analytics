import { Link } from 'react-router';
import { ArrowRight, Flame, TrendingUp, Gauge, Users, UserPlus, Droplets } from 'lucide-react';
import type { HeatKey, HotRow, LiquidityMap } from '@shared/types';
import { methodology } from '@shared/methodology';
import { InfoTip, Marked, StateBadge, TokenAvatar } from '@/components/common';
import { ExternalButtons } from '@/components/external';
import { FlowBadge, FlowMeter, LpChip } from '@/components/liquidity';
import { count, pct, usd } from '@/lib/format';
import { cn } from '@/lib/utils';
import { MarketFindingShare } from '@/screens/ShareDialog';

/**
 * Hot by liquidity on Market Pulse, docs/METHODOLOGY.md#hot-by-liquidity. The server picks the tokens and writes every
 * sentence; this file draws the heat signals, the reserve and the two sides of trading. Labels are interface copy.
 */

const h = methodology.heat;
const signalInfo: Record<HeatKey, { label: string; icon: typeof Flame; rule: string; value: (v: number) => string }> = {
  price: { label: 'Price', icon: TrendingUp, rule: `24h price change at least +${pct(h.price, 0)}`, value: (v) => `${v >= 0 ? '+' : '−'}${pct(Math.abs(v), 0)}` },
  pace: { label: 'Pace', icon: Gauge, rule: `Last-hour volume × 24 at least ${h.pace}× the 24h volume`, value: (v) => `${v.toFixed(2)}×` },
  buyers: { label: 'Buyers', icon: UserPlus, rule: `24h buyers at least ${h.buyers}× sellers`, value: (v) => `${v.toFixed(2)}×` },
  wallets: { label: 'Wallets', icon: Users, rule: `At least ${count(h.wallets)} unique wallets in 24h`, value: (v) => count(v) },
  inflow: { label: 'Inflow', icon: Droplets, rule: `Liquidity Flow Inflow (reserve +${pct(methodology.liquidityFlow.move, 0)} over ${methodology.liquidityFlow.hours}h) or LP added`, value: (v) => `${v >= 0 ? '+' : '−'}${pct(Math.abs(v), 0)}` },
};

function HeatSignals({ row }: { row: HotRow }) {
  return (
    <ul className="grid grid-cols-5 gap-1" aria-label={`${row.fired} of ${row.signals.length} heat signals`}>
      {row.signals.map((signal) => {
        const info = signalInfo[signal.key];
        const Icon = info.icon;
        return (
          <li key={signal.key} title={`${info.rule}. Read: ${signal.value == null ? 'not read' : info.value(signal.value)}`}
            className={cn('flex flex-col items-center gap-0.5 rounded-md border px-1 py-1 text-center',
              signal.hit ? 'border-[#ff8a3d]/55 bg-[#ff8a3d]/10 text-[#ffb37a]' : 'border-border/60 text-muted-foreground/70')}>
            <Icon className="size-3.5" />
            <span className="text-[10px] font-semibold leading-none">{info.label}</span>
            <span className="text-[10px] leading-none num">{signal.value == null ? '—' : info.value(signal.value)}</span>
          </li>
        );
      })}
    </ul>
  );
}

function SidesBar({ buyers, sellers }: { buyers: number | null; sellers: number | null }) {
  if (buyers == null || sellers == null || buyers + sellers === 0) return null;
  const share = buyers / (buyers + sellers);
  return (
    <div className="grid gap-0.5">
      <div className="flex justify-between text-[10.5px] text-muted-foreground num"><span>{count(buyers)} buyers</span><span>{count(sellers)} sellers · 24h</span></div>
      <span className="flex h-1.5 overflow-hidden rounded-full bg-outflow/60"><span className="bg-inflow" style={{ width: `${share * 100}%` }} /></span>
    </div>
  );
}

function HotTile({ row, rank, snapshotId }: { row: HotRow; rank: number; snapshotId: number | null }) {
  const autopsy = `/autopsy/${row.mint}${snapshotId == null ? '' : `?snapshot=${snapshotId}`}`;
  return (
    <li className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-[#ff8a3d]/25 bg-background/60 p-3 hover:border-[#ff8a3d]/55">
      <div className="flex items-start gap-2">
        <Link to={autopsy} className="flex min-w-0 flex-1 items-center gap-2 hover:text-primary">
          <span className="relative">
            <TokenAvatar image={row.image} mint={row.mint} symbol={row.symbol} size={34} />
            <span className="absolute -top-1.5 -left-1.5 grid size-4 place-items-center rounded-full bg-[#ff8a3d] text-[9.5px] font-bold text-black num">{rank}</span>
          </span>
          <span className="min-w-0 leading-tight">
            <span className="flex items-center gap-1.5"><span className="truncate text-[15px] font-bold">{row.symbol.toUpperCase()}</span><StateBadge state={row.state} className="px-1.5 py-0 text-[10.5px]" /></span>
            <span className="block truncate text-[11px] text-muted-foreground">{row.dex} · {row.launchpad}{row.trending ? ' · trending' : ''}</span>
          </span>
        </Link>
        <span className="flex shrink-0 items-center gap-1 rounded-full border border-[#ff8a3d]/50 px-2 py-0.5 text-[11px] font-bold text-[#ffb37a] num"><Flame className="size-3" />{row.fired}/{row.signals.length}</span>
      </div>
      <div className="grid grid-cols-3 gap-2 text-[11px]">
        <span className="grid"><span className="text-muted-foreground">Price 24h</span><b className={cn('text-[14px] num', (row.priceChange24h ?? 0) >= 0 ? 'text-inflow' : 'text-outflow')}>{row.priceChange24h == null ? '—' : `${row.priceChange24h >= 0 ? '+' : '−'}${pct(Math.abs(row.priceChange24h), 0)}`}</b></span>
        <span className="grid"><span className="text-muted-foreground">Volume 24h</span><b className="text-[14px] num">{usd(row.volume24h)}</b></span>
        <span className="grid"><span className="text-muted-foreground">Vol ÷ reserve</span><b className="text-[14px] num">{row.turnover == null ? '—' : `${row.turnover.toFixed(1)}×`}</b></span>
      </div>
      <div className="grid gap-1 rounded-lg border bg-white/[0.02] px-2.5 py-2">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="text-muted-foreground">Reserve {row.flow.hours != null ? `${Math.round(row.flow.hours)}h` : ''}</span>
          <span className="flex items-center gap-1"><FlowBadge flow={row.flow} /><LpChip lp={row.flow.lp} /></span>
        </div>
        <FlowMeter change={row.flow.change} />
        <span className="text-[11px] num">{usd(row.flow.reserveBefore)} → <b>{usd(row.flow.reserveNow)}</b></span>
      </div>
      <HeatSignals row={row} />
      <SidesBar buyers={row.buyers} sellers={row.sellers} />
      <ul className="space-y-1 text-[12px] leading-snug text-foreground/85">{row.text.map((line) => <li key={line}><Marked text={line} /></li>)}</ul>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t pt-2">
        <Link to={`${autopsy}#liquidity-pulse`} className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline">Token Autopsy <ArrowRight className="size-3.5" /></Link>
        <ExternalButtons mint={row.mint} pool={row.pool} className="max-xl:[&_a]:px-1.5 max-xl:[&_a]:text-[11px]" />
      </div>
    </li>
  );
}

/** Market Pulse: tokens whose trading heats up on a pool that is not losing liquidity. */
export function HotPanel({ data, id }: { data: LiquidityMap; id?: string }) {
  const hot = data.hot;
  return (
    <section id={id} aria-labelledby="hot-title" className="panel scroll-mt-20 p-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[12px] font-semibold text-[#ffb37a]"><Flame className="size-4" /> Hot by liquidity{data.read > 0 && ` · ${count(hot.count)} of ${count(hot.read)} backed pools`}
            <InfoTip>Five heat signals counted on each token of the snapshot: price, trading pace, buyers over sellers, wallet breadth and liquidity inflow. Only pools that are backed are read: the reserve was read twice, it is not an Outflow, no LP was removed and it holds at least {usd(h.minReserve)}. Hot at {h.minSignals} or more signals. A count of signals, not a forecast; no lifecycle state reads it, so a Zombie token can be hot.</InfoTip></p>
          <h2 id="hot-title" className="mt-1 text-[18px] leading-tight font-semibold">Where is trading heating up on a pool that keeps its liquidity?</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hot.rows.length > 0 && <MarketFindingShare topic="hot" snapshotId={data.snapshotId} label="Share hot pools" />}
          <Link to={`/screener?flow=Inflow&sort=flow${data.snapshotId == null ? '' : `&snapshot=${data.snapshotId}`}`} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-primary hover:underline">All inflows in Token Screener <ArrowRight className="size-3.5" /></Link>
        </div>
      </header>
      <ul className="mt-2 space-y-1 text-[13px] leading-relaxed">{hot.text.map((line) => <li key={line}><Marked text={line} /></li>)}</ul>
      {hot.rows.length > 0 && <ol className="mt-3 grid gap-3 sm:grid-cols-2 min-[1300px]:grid-cols-3">{hot.rows.map((row, index) => <HotTile key={row.mint} row={row} rank={index + 1} snapshotId={data.snapshotId} />)}</ol>}
    </section>
  );
}
