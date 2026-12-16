import { useChartWidth } from '@/lib/chart-width';
import { Link, useNavigate } from 'react-router';
import { peerSpan } from '@shared/peer-map';
import { ArrowDownRight, ArrowRight, Layers3, Waves } from 'lucide-react';
import { methodology } from '@shared/methodology';
import type { CategoryMap, ExitLevel, PoolDepth, State } from '@shared/types';
import { InfoTip, Marked, TokenAvatar, stateColor } from '@/components/common';
import { SegmentGlyph } from '@/components/launchpad';
import { count, pct, usd } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Token Autopsy answers 5 and 6, docs/METHODOLOGY.md#depth-and-category: how deep the pool it trades in is (where it
 * launched, its pools by reserve, and positions against the main one), and where that depth sits among tokens of the same
 * category. Every sentence comes from the API; the pictures draw its numbers.
 */

export const venue = (id: string) => ({ 'pump-fun': 'Pump.fun', pumpswap: 'PumpSwap', raydium: 'Raydium', 'raydium-clmm': 'Raydium', 'raydium-cp': 'Raydium', 'raydium-launchlab': 'LaunchLab', meteora: 'Meteora', 'meteora-damm-v2': 'Meteora', 'meteora-dbc': 'Meteora DBC', orca: 'Orca' } as Record<string, string>)[id] ?? id;
const poolColors = ['#4fb8ff', '#9b7bf0', '#f5c84c', '#27e38a', '#f08a4b', '#8b93a7'];
const bandColor: Record<ExitLevel, string> = { High: 'var(--alive)', Medium: '#f5c84c', Low: 'var(--zombie)', Unknown: '#8b93a7' };

function Shell({ id, icon: Icon, title, tip, children, links, base = '', compact, action }: {
  id?: string; icon: typeof Waves; title: string; tip: string; children: React.ReactNode; links: { label: string; anchor: string }[];
  /** Path the evidence links start from: empty on Token Autopsy, `/autopsy/<mint>` elsewhere. */
  base?: string; compact?: boolean; action?: React.ReactNode;
}) {
  return (
    <section id={id} aria-label={title} className={cn('flex h-full min-w-0 scroll-mt-16 flex-col gap-3', compact ? 'rounded-lg border p-3' : 'panel px-4 py-3.5')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-muted-foreground">
          <Icon className="size-4 text-primary" /><span className={cn(compact && 'text-[13.5px] font-semibold text-foreground')}>{title}</span><InfoTip>{tip}</InfoTip>
        </p>
        {action}
      </div>
      {children}
      <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
        {links.map((item) => (
          <Link key={item.anchor} to={`${base}#${item.anchor}`} className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11.5px] text-muted-foreground hover:border-primary/50 hover:text-foreground">{item.label}<ArrowDownRight className="size-3" /></Link>
        ))}
      </div>
    </section>
  );
}

function holderPosition(depth: PoolDepth) {
  if (!depth.mainReserve || !depth.holderUsd || depth.holderUsd <= 0) return null;
  const share = depth.holderUsd / depth.mainReserve;
  const level: ExitLevel = share <= methodology.exit.high ? 'High' : share <= methodology.exit.medium ? 'Medium' : 'Low';
  return { usd: depth.holderUsd, share, level, holder: true };
}

/** Position sizes on a log axis against the main reserve: green within Exit High, amber within Medium, red beyond. */
function PositionLadder({ depth }: { depth: PoolDepth }) {
  const [chart, W] = useChartWidth<SVGSVGElement>(560);
  const { bands, mainReserve, ladder } = depth;
  if (!bands || !mainReserve) return null;
  const holder = holderPosition(depth);
  const marks = [...ladder.map((rung) => ({ usd: rung.usd, share: rung.share, level: rung.level, holder: false })),
    ...(holder ? [holder] : [])];
  const lo = Math.log10(Math.min(10, ...marks.map((mark) => mark.usd)) );
  const hi = Math.log10(Math.max(mainReserve * 1.6, ...marks.map((mark) => mark.usd * 1.6)));
  const H = 132, padX = 14, axisY = 80;
  const x = (usdValue: number) => padX + ((Math.log10(Math.max(usdValue, 1)) - lo) / (hi - lo)) * (W - 2 * padX);
  const zones = [
    { from: 10 ** lo, to: bands.highUsd, color: bandColor.High, label: 'Exit High' },
    { from: bands.highUsd, to: bands.mediumUsd, color: bandColor.Medium, label: 'Medium' },
    { from: bands.mediumUsd, to: 10 ** hi, color: bandColor.Low, label: 'Low' },
  ];
  return (
    <svg ref={chart} width="100%" height={H} viewBox={`0 0 ${W} ${H}`} className="block" role="img" aria-label={`Positions against the ${usd(mainReserve)} main pool reserve: up to ${usd(bands.highUsd)} Exit High, up to ${usd(bands.mediumUsd)} Medium`}>
      {zones.map((zone) => (
        <g key={zone.label}>
          <rect x={x(zone.from)} y={axisY - 9} width={Math.max(0, x(zone.to) - x(zone.from))} height={18} fill={zone.color} opacity={0.22} />
          <text x={(x(zone.from) + x(zone.to)) / 2} y={axisY + 4} textAnchor="middle" fontSize={10.5} fill={zone.color} fontWeight={600}>{zone.label}</text>
        </g>
      ))}
      {/* The whole main reserve: a position this size would be the pool. */}
      <line x1={x(mainReserve)} x2={x(mainReserve)} y1={axisY - 22} y2={axisY + 40} stroke="currentColor" strokeDasharray="3 3" opacity={0.6} />
      <text x={Math.min(W - 58, Math.max(58, x(mainReserve)))} y={axisY + 48} textAnchor="middle" fontSize={10} fill="currentColor" opacity={0.75}>reserve {usd(mainReserve)}</text>
      {marks.map((mark, index) => {
        const cx = x(mark.usd);
        // Rungs alternate above and below the axis; the holder-sized position has its own lane at the top.
        const up = mark.holder || index % 2 === 0;
        const cy = mark.holder ? axisY - 54 : up ? axisY - 28 : axisY + 30;
        const right = cx > W / 2;
        return (
          <g key={`${mark.usd}-${mark.holder}`}>
            <line x1={cx} x2={cx} y1={axisY + (up ? -9 : 9)} y2={cy + (up ? 9 : -9)} stroke={bandColor[mark.level]} opacity={0.7} />
            {mark.holder
              ? <rect x={cx - 7} y={cy - 7} width={14} height={14} transform={`rotate(45 ${cx} ${cy})`} fill={bandColor[mark.level]} fillOpacity={0.3} stroke={bandColor[mark.level]} />
              : <><circle cx={cx} cy={cy} r={8.5} fill={bandColor[mark.level]} fillOpacity={0.28} stroke={bandColor[mark.level]} /><text x={cx} y={cy + 3.5} textAnchor="middle" fontSize={10} fontWeight={700} fill={bandColor[mark.level]}>$</text></>}
            <text x={right ? cx - 12 : cx + 12} y={cy + 3.5} textAnchor={right ? 'end' : 'start'} fontSize={10} fill="currentColor">{mark.holder ? 'holder size ' : ''}{usd(mark.usd, 0)}<tspan opacity={0.6}> · {mark.share == null ? '—' : pct(mark.share, mark.share < 0.01 ? 1 : 0)}</tspan></text>
          </g>
        );
      })}
    </svg>
  );
}

/** The same positions as rows with a bar of their share of the main reserve, for a narrow panel. */
function LadderRows({ depth, includeHolder = false }: { depth: PoolDepth; includeHolder?: boolean }) {
  if (!depth.mainReserve) return null;
  const holder = includeHolder ? holderPosition(depth) : null;
  const rows = [...depth.ladder.map((rung) => ({ ...rung, holder: false })), ...(holder ? [holder] : [])];
  return (
    <ul className="grid gap-1" aria-label="Positions against the main pool reserve">
      {rows.map((rung) => (
        <li key={rung.holder ? 'holder' : rung.usd} className="grid grid-cols-[4rem_minmax(0,1fr)_5.5rem] items-center gap-2 text-[11.5px]">
          <span className="font-semibold num">{rung.holder && <span className="block font-normal text-muted-foreground">Holder size</span>}{usd(rung.usd, 0)}</span>
          <span className="relative h-2 overflow-hidden rounded-full bg-muted">
            <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(1, rung.share ?? 0) * 100}%`, background: bandColor[rung.level] }} />
            <span className="absolute inset-y-0 border-l border-dashed border-white/50" style={{ left: `${methodology.exit.high * 100}%` }} />
            <span className="absolute inset-y-0 border-l border-dashed border-white/50" style={{ left: `${methodology.exit.medium * 100}%` }} />
          </span>
          <span className="text-right num"><span style={{ color: bandColor[rung.level] }} className="font-semibold">{rung.level}</span> <span className="text-muted-foreground">{rung.share == null ? '—' : pct(Math.min(rung.share, 9.99), rung.share < 0.01 ? 1 : 0)}{(rung.share ?? 0) > 9.99 ? '+' : ''}</span></span>
        </li>
      ))}
      <li className="text-[10.5px] text-muted-foreground">Bar: share of the {usd(depth.mainReserve)} main reserve; dashed at {pct(methodology.exit.high, 0)} and {pct(methodology.exit.medium, 0)}.</li>
    </ul>
  );
}

export function PoolDepthCard({ depth, mint, compact, action }: { depth: PoolDepth; mint?: string; compact?: boolean; action?: React.ReactNode }) {
  const total = depth.allReserve ?? 0;
  return (
    <Shell id={compact ? undefined : 'pool-depth'} compact={compact} action={action} base={mint ? `/autopsy/${mint}` : ''} icon={Waves} title="How deep is its pool?" links={[{ label: 'Exit Capacity', anchor: 'exit-capacity' }, { label: 'Pool migration', anchor: 'pool-migration' }]}
      tip={`Where the token launched and the pools it trades in now, by USD reserve as CoinGecko reads them. Below: positions of ${methodology.depthMap.ladderUsd.map((value) => usd(value, 0)).join(', ')} as a share of the main pool reserve, on a log scale. Within ${pct(methodology.exit.high, 0)} of the reserve reads Exit High, within ${pct(methodology.exit.medium, 0)} Medium, above that Low. The diamond is the holder-sized position Exit Capacity reads. Estimate by reserve, not an execution simulation.`}>
      <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
        <span className="flex items-center gap-1.5"><SegmentGlyph kind="launchpad" name={depth.launchpad} /><span><span className="block text-[10.5px] text-muted-foreground">Launched on</span><span className="font-semibold">{depth.launchpad}</span></span></span>
        <ArrowRight className="size-3.5 text-muted-foreground" />
        <span><span className="block text-[10.5px] text-muted-foreground">Main pool</span><span className="font-semibold">{venue(depth.dex)}</span></span>
        {depth.mainReserve != null && <span className="ml-auto text-right"><span className="block text-[10.5px] text-muted-foreground">Reserve, all pools read</span><span className="text-[17px] font-bold num">{usd(depth.allReserve)}</span></span>}
      </div>
      {depth.pools.length > 0 && total > 0 && (
        <div className="grid gap-1.5">
          <div className="flex h-7 w-full gap-px overflow-hidden rounded-md bg-muted" role="img" aria-label={depth.pools.map((pool) => `${venue(pool.dex)} ${usd(pool.reserveUsd)}`).join(', ')}>
            {depth.pools.map((pool, index) => (
              <span key={pool.pool} title={`${venue(pool.dex)}${pool.main ? ' · main pool' : ''}: ${usd(pool.reserveUsd)} (${pct(pool.reserveUsd / total, 0)})`}
                className={cn('flex min-w-[3px] items-center overflow-hidden px-1.5 text-[10.5px] font-semibold whitespace-nowrap text-black/80', pool.main && 'ring-1 ring-inset ring-white/60')}
                style={{ width: `${(pool.reserveUsd / total) * 100}%`, background: poolColors[index % poolColors.length] }}>
                {pool.reserveUsd / total > 0.16 ? `${venue(pool.dex)} ${usd(pool.reserveUsd, 0)}` : ''}
              </span>
            ))}
          </div>
          <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
            {depth.pools.map((pool, index) => <li key={pool.pool} className="flex items-center gap-1"><span className="size-2 rounded-sm" style={{ background: poolColors[index % poolColors.length] }} />{venue(pool.dex)}{pool.main ? ' (main)' : ''} <span className="num">{usd(pool.reserveUsd, 0)}</span></li>)}
          </ul>
        </div>
      )}
      {compact ? <LadderRows depth={depth} /> : (
        <div className="@container">
          <div className="hidden @min-[32rem]:block"><PositionLadder depth={depth} /></div>
          <div className="@min-[32rem]:hidden"><LadderRows depth={depth} includeHolder /></div>
        </div>
      )}
      {depth.bands ? (
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-muted-foreground">
          <div><dt>Exit High limit</dt><dd className="num font-semibold text-foreground">{usd(depth.bands.highUsd)}</dd></div>
          <div><dt>Exit Medium limit</dt><dd className="num font-semibold text-foreground">{usd(depth.bands.mediumUsd)}</dd></div>
        </dl>
      ) : <p className="text-[12px] text-muted-foreground">Main pool reserve unavailable.</p>}
    </Shell>
  );
}

const activeStates = new Set<State>(['Golden', 'Alive', 'Reviving']);

/**
 * The category's liquidity map: every token of the same sector (or launchpad) by main pool reserve (across) and 24h
 * turnover, volume ÷ reserve (up), both log scale; colour is state, size 24h wallets. This token is its avatar.
 */
function PeerScatter({ category, onPick }: { category: CategoryMap; onPick?: (mint: string) => void }) {
  const navigate = useNavigate();
  const [chart, W] = useChartWidth<SVGSVGElement>(560);
  const points = category.points.filter((point) => point.reserveUsd > 0);
  if (points.length < 2) return <p className="py-10 text-center text-[13px] text-muted-foreground">Too few tokens of this category to map.</p>;
  const turn = (point: (typeof points)[number]) => Math.max(point.volumeUsd / point.reserveUsd, 0.001);
  const xs = points.map((point) => Math.log10(point.reserveUsd));
  const ys = points.map((point) => Math.log10(turn(point)));
  // Axes span the 2nd to 98th percentile so a few extreme pools do not squeeze the rest; points beyond sit on the edge.
  const [x0, x1] = peerSpan(xs, 0.15);
  const [y0, y1] = peerSpan(ys, 0.2);
  const H = 280, pad = { l: 53, r: 28, t: 18, b: 30 };
  const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
  const x = (reserve: number) => pad.l + clamp((Math.log10(reserve) - x0) / (x1 - x0), 0, 1) * (W - pad.l - pad.r);
  const y = (value: number) => pad.t + (1 - clamp((Math.log10(value) - y0) / (y1 - y0), 0, 1)) * (H - pad.t - pad.b);
  const maxWallets = Math.max(1, ...points.map((point) => point.wallets ?? 0));
  const self = points.find((point) => point.self);
  // Reserve where the reference position reads Exit High, and where it reads Medium.
  const lines = [
    { reserve: methodology.positionProbeUsd / methodology.exit.high, label: `${usd(methodology.positionProbeUsd, 0)} at Exit High →`, color: bandColor.High },
    { reserve: methodology.positionProbeUsd / methodology.exit.medium, label: `${usd(methodology.positionProbeUsd, 0)} at Exit Medium →`, color: bandColor.Medium },
  ].filter((line) => Math.log10(line.reserve) > x0 && Math.log10(line.reserve) < x1);
  const xTicks = [1e3, 1e4, 1e5, 1e6, 1e7, 1e8].filter((tick) => Math.log10(tick) >= x0 && Math.log10(tick) <= x1);
  const yTicks = [0.01, 0.1, 1, 10, 100].filter((tick) => Math.log10(tick) >= y0 && Math.log10(tick) <= y1);
  return (
    <svg ref={chart} width="100%" height={H} viewBox={`0 0 ${W} ${H}`} className="block" role="img" aria-label={`${category.name} tokens by pool reserve and turnover`}>
      {xTicks.map((tick) => <g key={tick}><line x1={x(tick)} x2={x(tick)} y1={pad.t} y2={H - pad.b} stroke="currentColor" opacity={0.07} /><text x={x(tick)} y={H - pad.b + 13} textAnchor="middle" fontSize={10} fill="currentColor" opacity={0.55}>{usd(tick, 0)}</text></g>)}
      {yTicks.map((tick) => <g key={tick}><line x1={pad.l} x2={W - pad.r} y1={y(tick)} y2={y(tick)} stroke="currentColor" opacity={0.07} /><text x={pad.l - 5} y={y(tick) + 3} textAnchor="end" fontSize={10} fill="currentColor" opacity={0.55}>{tick >= 1 ? `${tick}×` : `${tick * 100}%`}</text></g>)}
      {lines.map((line, index) => <g key={line.label}><line x1={x(line.reserve)} x2={x(line.reserve)} y1={pad.t} y2={H - pad.b} stroke={line.color} strokeDasharray="4 3" opacity={0.6} /><text x={Math.min(x(line.reserve) + 3, W - 126)} y={pad.t + 10 + index * 12} fontSize={9.5} fill={line.color}>{line.label}</text></g>)}
      <text x={(pad.l + W - pad.r) / 2} y={H - 3} textAnchor="middle" fontSize={10.5} fill="currentColor" opacity={0.7}>Main pool reserve → deeper</text>
      <text x={11} y={(pad.t + H - pad.b) / 2} textAnchor="middle" fontSize={10.5} fill="currentColor" opacity={0.7} transform={`rotate(-90 11 ${(pad.t + H - pad.b) / 2})`}>24h volume ÷ reserve</text>
      {points.filter((point) => !point.self).map((point) => (
        <circle key={point.mint} cx={x(point.reserveUsd)} cy={y(turn(point))} r={2.5 + Math.sqrt((point.wallets ?? 0) / maxWallets) * 7}
          fill={stateColor[point.state]} fillOpacity={activeStates.has(point.state) ? 0.55 : 0.25} stroke={stateColor[point.state]} strokeOpacity={0.6} className="cursor-pointer"
          onClick={() => (onPick ? onPick(point.mint) : navigate(`/autopsy/${point.mint}#pool-depth`))}>
          <title>{`$${point.symbol.toUpperCase()} · ${point.state}\nReserve ${usd(point.reserveUsd)} · 24h volume ${usd(point.volumeUsd)}${point.wallets != null ? ` · ${count(point.wallets)} wallets` : ''}`}</title>
        </circle>
      ))}
      {self && (
        <g>
          <circle cx={x(self.reserveUsd)} cy={y(turn(self))} r={15} fill="none" stroke="var(--primary)" strokeWidth={2} />
          <foreignObject x={x(self.reserveUsd) - 12} y={y(turn(self)) - 12} width={24} height={24}><TokenAvatar image={self.image} symbol={self.symbol} mint={self.mint} size={24} /></foreignObject>
          <text x={x(self.reserveUsd) + (x(self.reserveUsd) > W / 2 ? -18 : 18)} textAnchor={x(self.reserveUsd) > W / 2 ? 'end' : 'start'} y={y(turn(self)) + 4} fontSize={11} fontWeight={700} fill="var(--primary)">${self.symbol.toUpperCase().slice(0, 12)}</text>
        </g>
      )}
    </svg>
  );
}

export function CategoryMapCard({ category, mint, compact, onPick, action }: { category: CategoryMap; mint?: string; compact?: boolean; onPick?: (mint: string) => void; action?: React.ReactNode }) {
  return (
    <Shell id={compact ? undefined : 'category-map'} compact={compact} action={action} base={mint ? `/autopsy/${mint}` : ''} icon={Layers3} title={`Where does it sit among ${category.name} tokens?`} links={[{ label: 'Lifecycle story', anchor: 'status-timeline' }, { label: 'Liquidity, depth and exit', anchor: 'liquidity-flow' }]}
      tip={`Every ${category.key === 'sector' ? `${category.name} token` : `token launched on ${category.name}`} with a pool in this snapshot (up to ${methodology.depthMap.peerTokens} by 24h volume): main pool reserve across, 24h volume ÷ reserve up, both log scale. Colour is the lifecycle state, size the 24h wallets. Dashed lines: the reserve from which a ${usd(methodology.positionProbeUsd, 0)} position reads Exit High and Medium. Below, the category by depth band with how many read Golden, Alive or Reviving. Counts in one snapshot, not a probability. Click a token to open its Autopsy.`}>
      <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
        <SegmentGlyph kind={category.key} name={category.name} />
        <span><span className="block text-[10.5px] text-muted-foreground">{category.key === 'sector' ? 'Sector' : 'Launchpad'} · this snapshot</span><span className="font-semibold">{category.name} · {count(category.n)} tokens</span></span>
        {category.rank != null && <span className="ml-auto text-right"><span className="block text-[10.5px] text-muted-foreground">Depth rank</span><span className="text-[17px] font-bold num">#{count(category.rank)}<span className="text-[12px] font-normal text-muted-foreground"> of {count(category.n)}</span></span></span>}
      </div>
      <PeerScatter category={category} onPick={onPick} />
      <div className="grid grid-cols-3 gap-1.5">
        {category.bands.map((band) => (
          <div key={band.band} className="rounded-md border px-2 py-1.5" style={{ borderColor: `color-mix(in srgb, ${bandColor[band.band]} 35%, transparent)` }}>
            <p className="text-[10.5px] text-muted-foreground">{usd(methodology.positionProbeUsd, 0)} at Exit <span style={{ color: bandColor[band.band] }} className="font-semibold">{band.band}</span></p>
            <p className="text-[13px] font-semibold num">{band.n >= methodology.confirmMin ? `${count(band.active)} of ${count(band.n)}` : `n ${count(band.n)}`} <span className="text-[10.5px] font-normal text-muted-foreground">active</span></p>
            <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-alive" style={{ width: band.n >= methodology.confirmMin ? `${(band.active / band.n) * 100}%` : '0%' }} /></span>
          </div>
        ))}
      </div>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] text-muted-foreground">{(['Golden', 'Alive', 'Reviving', 'Declining', 'Zombie', 'Dormant'] as State[]).map((state) => <span key={state} className="flex items-center gap-1"><span className="size-2 rounded-full" style={{ background: stateColor[state] }} />{state}</span>)}</p>
      <div className="grid gap-1">{category.text.map((line) => <p key={line} className="text-[12.5px] leading-snug text-foreground/90"><Marked text={line} /></p>)}</div>
    </Shell>
  );
}
