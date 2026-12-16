import { LoadingPanel } from '@/components/loading';
import { ExternalButtons, ExternalIcons, SolscanText } from '@/components/external';
import { solscanAccount } from '@shared/links';
import { toggleWatch, useWatchlist } from '@/lib/saved';
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router';
import { Pin, Activity, ArrowUpRight, BarChart3, Copy, Droplet, Repeat, Star, Users } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import type { Autopsy as AutopsyData, Signal } from '@shared/types';
import { methodology } from '@shared/methodology';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { screenQuestion, MoreSection, Attribution, Empty, Finding, InfoTip, PageHeader, SourceTag, EvidenceTag, StateBadge, stateColor, stateIcon, Marked, chartTooltipAppearance } from '@/components/common';
import { useAutopsy, useTokenIndex } from '@/lib/api';
import { age, count, date, dateTime, day, pct, price, shortAddress, time, usd } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ExitPositionScale } from '@/components/read';
import { LifecycleStory } from '@/components/story';
import { DurabilityCard, MarginsCard } from '@/components/durability';
import { TradingStructure } from '@/components/structure';
import { GoldenTimeline } from '@/components/golden';
import { PoolMigration, PoolStatus } from '@/components/migration';
import { MoveQuestions } from '@/components/questions';
import { DecisionStrip, WalletMap } from '@/components/strip';
import { CategoryMapCard, PoolDepthCard } from '@/components/depth';
import { MoveVerdict, poolsMatter } from '@/components/verdict';
import { TokenFindingShare, TokenShareDialog } from './ShareDialog';
import { GradeChip, GradedAvatar, LensChecks, LensStandouts, grades } from '@/components/watch';
import { GoldenLadder, GoldenStageChip } from '@/components/golden-stage';
import { FlowBadge, FlowDetail, LpChip } from '@/components/liquidity';
import { DurabilityChip } from '@/components/durability';
import { Share2, ShieldCheck } from 'lucide-react';

const signalIcon: Record<Signal['key'], typeof Repeat> = { repetition: Repeat, cycling: Activity, concentration: Users, turnover: Droplet, noExpansion: BarChart3 };

function Metric({ label, value, change, suffix }: { label: string; value: string; change: number | null; suffix?: string }) {
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <p className="text-[12px] text-foreground/75">{label}</p>
      <p className="mt-0.5 whitespace-nowrap text-base leading-tight font-bold tabular-nums num sm:text-lg">{value}</p>
      <p className={cn('mt-0.5 text-[12.5px] num', change == null ? 'text-muted-foreground' : change >= 0 ? 'text-alive' : 'text-zombie')}>
        {change == null ? '—' : `${change >= 0 ? '▲ ' : '▼ '}${pct(Math.abs(change))}`} {suffix && <span className="text-[11px]">{suffix}</span>}
      </p>
    </div>
  );
}

/** Holder count over time from CoinGecko holders_chart, with the 6h and 24h change. Evidence only. */
function HoldersCard({ data }: { data: AutopsyData }) {
  const points = data.holdersHistory;
  const change = (value: number | null) => <span className={cn('num', value == null ? 'text-muted-foreground' : value >= 0 ? 'text-alive' : 'text-zombie')}>{value == null ? '—' : `${value >= 0 ? '+' : '−'}${pct(Math.abs(value), 2)}`}</span>;
  return (
    <Card>
      <CardHeader className="flex-col items-start gap-0"><CardTitle><Users className="size-5 text-primary" /> Holders over time <SourceTag kind="live" at={data.sources?.readAt ?? null} detail="CoinGecko holders_chart" /> <InfoTip>Holder count of the token from CoinGecko tokens/{'{mint}'}/holders_chart over the last {methodology.holders.days} days. A change compares the newest reading with the newest one at least 6h or 24h older. Volume that rises while holders stay flat can come from the same wallets trading again. The Golden holder check reads the same series at the snapshot: holders up at least {pct(methodology.golden.holderGrowth, 0)} over {methodology.golden.holderHours}h.</InfoTip></CardTitle>
        <CardDescription className="flex flex-wrap gap-x-4">
          <span>Now <strong className="num text-foreground">{count(points.at(-1)!.holders)}</strong></span>
          <span>6h {change(data.holdersChange6h)}</span><span>24h {change(data.holdersChange)}</span>
          <span>{count(points.length)} readings · {dateTime(points[0].t)} – {dateTime(points.at(-1)!.t)} UTC</span>
        </CardDescription></CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={130}>
          <AreaChart data={points} margin={{ top: 6, left: 0, right: 0, bottom: 0 }}>
            <defs><linearGradient id="hc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4fb8ff" stopOpacity={0.35} /><stop offset="1" stopColor="#4fb8ff" stopOpacity={0} /></linearGradient></defs>
            <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} tickFormatter={(t) => day(t)} tick={{ fill: '#93a89d', fontSize: 10.5 }} axisLine={false} tickLine={false} minTickGap={40} />
            <YAxis hide domain={['auto', 'auto']} />
            <ChartTooltip {...chartTooltipAppearance} labelFormatter={(t) => dateTime(t as number)} formatter={(value) => [count(value as number), 'Holders']} />
            <Area isAnimationActive={false} dataKey="holders" stroke="#4fb8ff" fill="url(#hc)" strokeWidth={1.75} />
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

const exitTone = { High: 'border-alive/40 bg-alive/10 text-alive', Medium: 'border-declining/40 bg-declining/10 text-declining', Low: 'border-zombie/45 bg-zombie/10 text-zombie', Unknown: 'border-border text-muted-foreground' } as const;

/**
 * The token at a glance, above the answers: who it is, its state with the rule's short reason, the Golden stage, where
 * liquidity moved, Exit Capacity and how long the state has held, then the market figures. Share sits with it.
 */
function TokenStrip({ data, onShare, watching, onWatch }: { data: AutopsyData; onShare?: () => void; watching: boolean; onWatch: () => void }) {
  const { token } = data;
  const [copied, setCopied] = useState(false);
  const Icon = stateIcon[token.state];
  const flow = data.liquidityFlow;
  return (
    <section aria-label="Token" className="panel-glow relative overflow-hidden px-4 py-4">
      <span aria-hidden className="pointer-events-none absolute -top-16 -left-16 size-56 rounded-full opacity-25 blur-3xl" style={{ background: stateColor[token.state] }} />
      <div className="relative flex flex-wrap items-start gap-x-3 gap-y-3 sm:gap-x-5">
        <GradedAvatar image={token.image} mint={token.mint} symbol={token.symbol} grade={data.watch?.grade ?? (token.state === 'Golden' ? 'Golden' : null)} size={64} />
        <div className="min-w-0 flex-1 basis-[calc(100%-4.75rem)] sm:basis-[260px]">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="truncate text-xl leading-tight font-bold sm:text-[26px]" title={token.name}>{token.name.slice(0, 28)}</span>
            <button type="button" className="flex items-center min-w-0 gap-1.5 rounded-md border px-2 py-0.5 text-[14px] font-semibold cursor-pointer" title="Copy mint address" onClick={async () => { await navigator.clipboard.writeText(token.mint); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>
              <span className="truncate">${token.symbol.toUpperCase()}</span> <Copy className="size-3.5" />{copied && <span className="text-[11px] text-primary">copied</span>}
            </button></p>
          <p className="mt-1 text-[12.5px] text-foreground/75">{token.sector === 'Unclassified' ? 'Token' : token.sector === 'Meme' ? 'Memecoin' : token.sector} · Launched {date(token.poolCreatedAt)} ({age(token.poolCreatedAt).split(' ')[0]} ago) · {token.launchpad}</p>
          {/* The lifecycle marks first: state, Golden stage, liquidity, exit and durability, each with its own evidence below. */}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[14px] font-semibold" style={{ borderColor: `color-mix(in srgb, ${stateColor[token.state]} 55%, transparent)`, background: `color-mix(in srgb, ${stateColor[token.state]} 12%, transparent)`, color: stateColor[token.state] }}>
              <Icon className="size-4" />{token.state}
            </span>
            {data.golden && data.golden.stage !== 'confirmed' ? <GoldenStageChip golden={data.golden} /> : data.watch?.grade && <GradeChip grade={data.watch.grade} />}
            <a href="#liquidity-pulse"><FlowBadge flow={flow} className="py-[3px]" /></a>
            <LpChip lp={flow.lp} />
            <a href="#exit-capacity" className={cn('inline-flex items-center gap-1 rounded-md border px-1.5 py-[2px] text-[11px] font-semibold', exitTone[data.exit.level])} title="Exit Capacity, estimate by reserve"><ShieldCheck className="size-3" />Exit {data.exit.level}</a>
            {data.durability.level !== 'Unknown' && <DurabilityChip level={data.durability.level} />}
          </div>
          <p className="mt-2 max-w-[70ch] text-[13px] leading-relaxed text-foreground/90" title={data.glossary[token.state].text}><span className="font-semibold">{data.glossary[token.state].tag}.</span> <Marked text={token.reason || token.why} /></p>
          {/* Why this state at a glance: the five Zombie signals as pips, opening the rule audit below. */}
          <Link to="#token-evidence" className="mt-2 inline-flex items-center gap-2 rounded-md text-[11.5px] text-muted-foreground hover:text-foreground" title="Open the rule audit">
            <span className="flex gap-1" aria-hidden>{token.signals.map((signal) => <span key={signal.key} title={`${signal.label}: ${signal.hit ? 'fired' : signal.value == null ? 'not read' : 'below cutoff'}`} className={cn('h-2 w-5 rounded-full', signal.hit ? 'bg-zombie' : signal.value == null ? 'bg-white/10' : 'bg-white/25')} />)}</span>
            <span className="num">{token.signals.filter((signal) => signal.hit).length} of {methodology.signalCount} Zombie signals · Zombie at {methodology.zombieScore}</span>
          </Link>
        </div>
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:shrink-0 sm:flex-col sm:items-end">
          {/* Act on the read here: keep the token, share the card, or check it on the source terminal and onchain. */}
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Button className="max-sm:gap-1 max-sm:px-1.5 max-sm:text-xs" aria-pressed={watching} aria-label={watching ? 'Remove from Watchlist' : 'Add to Watchlist'} variant="outline" onClick={onWatch}><Star className={cn(watching && 'fill-current text-[#f5c84c]')} /> <span className="sm:hidden">{watching ? 'Watching' : 'Watchlist'}</span><span className="hidden sm:inline">{watching ? 'Watching' : 'Add to Watchlist'}</span></Button>
            {onShare && <Button className="max-sm:gap-1 max-sm:px-1.5 max-sm:text-xs" aria-label="Share Token Card" onClick={onShare}><Share2 /><span className="sm:hidden">Token Card</span><span className="hidden sm:inline">Share Token Card</span></Button>}
          </div>
          <ExternalButtons mint={token.mint} pool={token.pool} coingeckoId={data.info.coingeckoId} className="hidden sm:flex sm:justify-end" />
          <ExternalIcons mint={token.mint} pool={token.pool} coingeckoId={data.info.coingeckoId} className="gap-2 sm:hidden" />
          <div className="hidden h-[64px] w-[190px] 2xl:block">
            <p className="text-[12px] text-foreground/80">Price (7D)</p>
            <ResponsiveContainer width="100%" height={50}>
              <AreaChart data={data.candles}>
                <defs><linearGradient id="p7" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={(data.priceChange7d ?? 0) >= 0 ? '#27e38a' : '#f0566b'} stopOpacity={0.4} /><stop offset="1" stopColor="#f0566b" stopOpacity={0} /></linearGradient></defs>
                <YAxis hide domain={['auto', 'auto']} />
                <Area isAnimationActive={false} dataKey="c" stroke={(data.priceChange7d ?? 0) >= 0 ? '#27e38a' : '#f0566b'} fill="url(#p7)" strokeWidth={1.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      <div aria-label="Token metrics" className="relative mt-4 grid grid-cols-2 gap-2.5 border-t border-white/10 pt-3 xl:grid-cols-6">
        <Metric label="Price" value={price(token.metrics.priceUsd)} change={data.priceChange7d} suffix="(7D)" />
        <Metric label="Market Cap" value={usd(token.metrics.marketCapUsd ?? token.metrics.fdvUsd)} change={data.marketCapChange7d} suffix="(7D)" />
        <Metric label="24h Volume" value={usd(token.metrics.volume.h24)} change={data.volumeChange} suffix={data.volumePrior24h == null ? undefined : `vs ${usd(data.volumePrior24h)} prev. 24h`} />
        <Metric label="Liquidity" value={usd(token.metrics.reserveUsd)} change={data.reserveChange} />
        <Metric label={`Liquidity Flow (${methodology.liquidityFlow.hours}h)`} value={flow.level} change={flow.change} suffix={flow.reserveBefore != null ? `from ${usd(flow.reserveBefore)}` : undefined} />
        <Metric label="Holders" value={count(data.holdersHistory.at(-1)?.holders ?? data.info.holders)} change={data.holdersChange} suffix={data.holdersChange == null ? undefined : "(24h)"} />
      </div>
    </section>
  );
}

/** Watch grade of this token: why it is (or is not) on the watchlist, the Golden checks with their evidence, and its ranks. */
function WatchPanel({ data }: { data: AutopsyData }) {
  const lens = data.watch;
  if (!lens) return null;
  const { token } = data;
  const symbol = `$${token.symbol.toUpperCase()}`;
  const golden = lens.grade === 'Golden';
  const evidence: Record<string, [string, string]> = {
    signals: ['#token-evidence', 'Key Evidence'], exit: ['#exit-capacity', 'Exit Capacity'],
    flow: ['#golden-stage', 'Golden setup'], twoWay: ['#top-traders', 'Top traders'], entries: ['#golden-stage', 'Golden setup'], holders: ['#holders', 'Holders over time'],
  };
  return (
    <section id="watch-grade" aria-labelledby="watch-grade-title" className={cn('signal-enter panel grid scroll-mt-16 gap-4 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.15fr)]', golden && 'border-[#f5c84c]/45 bg-[#f5c84c]/[0.035]')}>
      <div className="min-w-0 space-y-2">
        <h2 id="watch-grade-title" className="flex flex-wrap items-center gap-2 text-[18px] font-semibold">
          {lens.grade ? <>Why {symbol} is <GradeChip grade={lens.grade} className="text-[13px]" /></> : <>Is {symbol} a token to watch?</>}
        </h2>
        <div className="rounded-lg border bg-background/50 p-2.5">
          <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-muted-foreground">Why {token.state} <StateBadge state={token.state} /></p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-foreground/85"><Marked text={token.reason || token.why} /></p>
        </div>
        <div className="rounded-lg border bg-background/50 p-2.5">
          <p className="text-[11.5px] font-semibold text-muted-foreground">{lens.grade ? `Why ${lens.grade}` : 'Watchlist'}</p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-foreground/90"><Marked text={lens.reason} /></p>
          {lens.grade && <p className="mt-1.5 text-[11px] text-muted-foreground">{lens.grade}: {grades[lens.grade].definition}.</p>}
        </div>
      </div>
      <div className="min-w-0 lg:border-l lg:border-white/10 lg:pl-4">
        <p className="text-[13px] font-semibold">Golden checks <span className="font-normal text-muted-foreground num">· {lens.checks.filter((check) => check.met).length} of {lens.checks.length} met</span></p>
        <div aria-hidden="true" className="mt-1.5 flex gap-1">{lens.checks.map((check) => <span key={check.key} className={cn('h-1.5 flex-1 rounded-full', check.met ? 'bg-[#f5c84c]' : 'bg-white/10')} />)}</div>
        <LensChecks lens={lens} className="mt-2.5" />
        <p className="mt-2.5 text-[11.5px] text-muted-foreground">Confirm in{' '}
          {[...new Map(lens.checks.map((check) => [evidence[check.key][0], evidence[check.key][1]])).entries()].map(([href, label], index) => (
            <span key={href}>{index > 0 && ' · '}<Link to={href} className="font-medium text-primary hover:underline">{label}</Link></span>
          ))}
        </p>
        <div className="mt-3"><GoldenTimeline history={data.goldenHistory} /></div>
      </div>
      <div className="min-w-0 lg:border-l lg:border-white/10 lg:pl-4">
        <p className="text-[13px] font-semibold">What stands out in this snapshot</p>
        {/* Measure, rank and sample size first; the interpretation they triggered follows. */}
        <div className="mt-2"><LensStandouts lens={lens} /></div>
        {lens.standouts.length > 0 && <p className="mt-2 text-[12.5px] leading-relaxed text-foreground/85"><Marked text={lens.interest} /></p>}
        <p className="mt-2 text-[11px] text-muted-foreground">Ranks compare {symbol} with the snapshot's CoinGecko trending tokens{lens.trending ? '' : ', which it is not part of'}.</p>
      </div>
    </section>
  );
}

/**
 * Rule audit: each Zombie Detector signal against its cutoff, as stored at the snapshot (the count that decided the
 * state) and recounted on the trade sample read now. The bar runs to twice the cutoff; the tick is the cutoff.
 */
function RuleAudit({ data }: { data: AutopsyData }) {
  const { token } = data;
  const sample = new Map((data.sample?.signals ?? []).map((signal) => [signal.key, signal]));
  const fired = token.signals.filter((signal) => signal.hit).length;
  return (
    <Card id="token-evidence" className="scroll-mt-16">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle className="flex flex-wrap items-center gap-2">Rule audit · <span style={{ color: stateColor[token.state] }}>{token.state}</span>
          <EvidenceTag sources={data.sources} of="state" detail={`${fired} of ${methodology.signalCount} signals`} />
          {data.sample && <EvidenceTag sources={data.sources} of="trades" detail={`trade sample: ${data.sample.score} of ${methodology.signalCount}`} />}
          <InfoTip>{`The five Zombie Detector signals against their cutoffs. Zombie needs ${methodology.zombieScore} of ${methodology.signalCount}. The bar runs to twice the cutoff and the tick marks the cutoff. Stored: the snapshot reading that decided the state. Sample: the same signal on the trades read when the page opened.`}</InfoTip></CardTitle>
        <CardDescription className="max-w-[90ch]"><Marked text={token.reason || token.why} /></CardDescription>
      </CardHeader>
      <CardContent className="mt-2 grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
        {token.signals.map((signal) => {
          const Icon = signalIcon[signal.key];
          const ratio = signal.value != null && signal.threshold ? signal.value / signal.threshold : null;
          const recount = sample.get(signal.key);
          return (
            <div key={signal.key} className={cn('grid gap-1.5 rounded-lg border px-3 py-2', signal.hit ? 'border-zombie/40 bg-zombie/[0.06]' : 'border-border bg-background/40')}>
              <p className="flex items-center gap-2 text-[12.5px] font-semibold"><Icon className={cn('size-4 shrink-0', signal.hit ? 'text-zombie' : 'text-muted-foreground')} />{signal.label}
                <span className={cn('ml-auto rounded px-1.5 text-[10.5px] font-bold', signal.hit ? 'bg-zombie/20 text-zombie' : 'bg-muted text-muted-foreground')}>{signal.hit ? 'Fired' : signal.value == null ? 'Not read' : 'Below'}</span></p>
              <span className="relative block h-1.5 overflow-hidden rounded-full bg-muted">
                {ratio != null && <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(1, ratio / 2) * 100}%`, background: signal.hit ? 'var(--zombie)' : '#4fb8ff' }} />}
                <span className="absolute top-0 left-1/2 h-full w-0.5 bg-foreground/70" />
              </span>
              <p className="text-[11.5px] leading-snug text-muted-foreground"><Marked text={signal.evidence} />{ratio != null && <span className="num"> · {ratio.toFixed(1)}× cutoff</span>}</p>
              {recount && recount.hit !== signal.hit && <p className="text-[11px] text-declining">Trade sample: {recount.hit ? 'fired' : 'below'} · <Marked text={recount.evidence} /></p>}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function VolumeLiquidity({ data }: { data: AutopsyData }) {
  const reserve = data.reserveHistory;
  const series = data.candles.map((candle) => ({ t: candle.t, volume: candle.v, liquidity: reserve.filter((row) => row.t <= candle.t + 4 * 3600000).at(-1)?.reserve ?? null }));
  if (series.length) series[series.length - 1].liquidity = data.token.metrics.reserveUsd;
  return (
    <Card className="h-full">
      <CardHeader className="flex-col items-start gap-0"><CardTitle>Volume vs. Liquidity <InfoTip>Volume from CoinGecko 4h candles. Liquidity is the pool reserve recorded by Token Pulse snapshots.</InfoTip></CardTitle>
        <span className="mt-1.5 flex gap-4 text-[11.5px] text-foreground/85"><span className="flex items-center gap-1.5"><span className="h-2 w-3.5 rounded-sm bg-primary" />Volume (4h)</span><span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-dormant" />Liquidity (USD)</span></span></CardHeader>
      <CardContent className="mt-2">
        {series.length < 2 ? <Empty className="h-[170px]">No candles for this pool.</Empty> : (
          <ResponsiveContainer width="100%" height={170}>
            <ComposedChart data={series} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
              <XAxis dataKey="t" tickFormatter={(t) => day(t)} tick={{ fill: '#93a89d', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={40} />
              <YAxis yAxisId="v" tickFormatter={(v) => usd(v, 1)} tick={{ fill: '#93a89d', fontSize: 11 }} axisLine={false} tickLine={false} width={50} tickCount={4} />
              <YAxis yAxisId="l" orientation="right" tickFormatter={(v) => usd(v, 1)} tick={{ fill: '#93a89d', fontSize: 11 }} axisLine={false} tickLine={false} width={50} domain={['auto', 'auto']} tickCount={4} />
              <ChartTooltip {...chartTooltipAppearance} labelFormatter={(t) => dateTime(t as number)} formatter={(value, name) => [usd(value as number), name]} />
              <Bar isAnimationActive={false} yAxisId="v" dataKey="volume" fill="#1fb86e" radius={[1, 1, 0, 0]} />
              <Line isAnimationActive={false} yAxisId="l" dataKey="liquidity" stroke="#9b7bf0" strokeWidth={2.2} dot={false} connectNulls />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

/** Top traders in the window: who made the volume, what each bought and sold, and who still holds. Sentences come from the API. */
const traderFilters = { all: 'All', entry: 'Large entries held', twoWay: 'Bought and sold', holders: 'Top 10 holders' } as const;

function TopTradersCard({ data }: { data: AutopsyData }) {
  const { traders } = data;
  const window = traders.window;
  const [filter, setFilter] = useState<keyof typeof traderFilters>('all');
  const rows = traders.rows.filter((row) => filter === 'all' || (filter === 'holders' ? !!row.holder : row.group === filter));
  return (
    <Card id="top-traders" className="scroll-mt-16">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle className="flex items-center gap-2"><Users className="size-4 text-primary" /> Top wallets by volume <EvidenceTag sources={data.sources} of="trades" />
          <InfoTip>The wallets with the most USD volume in the trades read from CoinGecko trades/range, with what each bought and sold there. Group marks the two Golden inputs: a large entry bought at least {pct(methodology.golden.entryShare, 1)} of the reserve and sold at most {pct(1 - methodology.golden.holdConviction, 0)} of it; two-way bought and sold in the window. Holder rank and share come from CoinGecko top_holders now (Analyst key). Window totals, not profit: CoinGecko top_traders is not available to this key. No role is named.</InfoTip></CardTitle>
        <CardDescription>{window ? `${count(window.trades)} trades by ${count(window.wallets)} wallets, ${dateTime(window.from)} – ${time(window.to)} UTC · ${window.complete ? 'whole window' : 'sample'}` : 'No trades read for the main pool.'}</CardDescription>
      </CardHeader>
      <CardContent className="mt-2 grid gap-3">
        {traders.text.filter((_, i) => traders.kinds[i] === 'caveat').map((line) => <Finding key={line} kind="caveat" size="sm"><Marked text={line} /></Finding>)}
        {traders.rows.length > 0 && (
          <div className="overflow-x-auto">
            <div role="group" aria-label="Filter wallets" className="mb-2 flex flex-wrap gap-1.5">
              {(Object.keys(traderFilters) as (keyof typeof traderFilters)[]).map((key) => {
                const n = key === 'all' ? traders.rows.length : traders.rows.filter((row) => (key === 'holders' ? !!row.holder : row.group === key)).length;
                return <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} disabled={!n}
                  className={cn('rounded-full border px-2.5 py-0.5 text-[11.5px] disabled:opacity-40', filter === key ? 'border-primary/60 bg-primary/15 text-foreground' : 'text-muted-foreground hover:text-foreground')}>{traderFilters[key]} <span className="num">{n}</span></button>;
              })}
            </div>
            <table className="w-full min-w-[720px] text-[12.5px]">
              <thead><tr className="text-[11.5px] text-muted-foreground">
                <th className="py-1 text-left font-normal">Wallet</th><th className="text-right font-normal">Bought</th><th className="text-right font-normal">Sold</th>
                <th className="text-right font-normal">Net</th><th className="text-right font-normal">Trades</th><th className="text-right font-normal">Share of volume</th><th className="pl-3 text-left font-normal">Group</th><th className="pl-3 text-left font-normal">Holds now</th>
              </tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.wallet} className="border-t border-white/5">
                    <td className="py-1.5"><SolscanText href={solscanAccount(row.wallet)} className="font-mono text-[12px] hover:text-primary">{shortAddress(row.wallet)}</SolscanText></td>
                    <td className="text-right num text-alive">{usd(row.boughtUsd)}</td>
                    <td className="text-right num text-zombie">{usd(row.soldUsd)}</td>
                    <td className={cn('text-right num font-semibold', row.side === 'buy' ? 'text-alive' : row.side === 'sell' ? 'text-zombie' : 'text-muted-foreground')}>
                      {row.side === 'even' ? <span className="mr-1 rounded border border-white/15 px-1 text-[10.5px] font-medium">≈ even</span> : null}{row.netUsd > 0 ? '+' : row.netUsd < 0 ? '−' : ''}{usd(Math.abs(row.netUsd))}</td>
                    <td className="text-right num text-muted-foreground">{count(row.buys)} / {count(row.sells)}</td>
                    <td className="text-right num">{pct(row.share)}</td>
                    <td className="pl-3 text-[11px]">{row.group === 'entry' ? <span className="rounded border border-golden/45 bg-golden/10 px-1.5 py-px font-semibold text-golden">Large entry held</span>
                      : row.group === 'twoWay' ? <span className="rounded border border-[#a78bfa]/45 bg-[#a78bfa]/10 px-1.5 py-px text-[#c4b5fd]">Two-way</span> : <span className="text-muted-foreground">One way</span>}</td>
                    <td className="pl-3 text-[12px]">{row.holder
                      ? <span className="inline-flex items-center gap-1 rounded-full border border-[#f5c84c]/40 bg-[#f5c84c]/10 px-2 py-0.5 text-[#f5c84c]">#{row.holder.rank ?? '–'} holder · {pct(row.holder.percentage != null ? row.holder.percentage / 100 : null)}{row.holder.valueUsd != null && <> · {usd(row.holder.valueUsd)}</>}</span>
                      : <span className="text-muted-foreground">{traders.holdersRead ? 'Not in top 10' : 'Not read'}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1.5 text-[11px] text-muted-foreground">Trades column: buys / sells in the window. ≈ even: net within {pct(methodology.traders.evenShare, 0)} of the wallet’s window volume. Holds now: rank and share of supply among CoinGecko’s ten largest holders. Group: what the wallet did in this window, not who it is.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Repeating({ data }: { data: AutopsyData }) {
  const { size, count: repeated, share, series } = data.repeating;
  return (
    <Card className="h-full">
      <CardHeader className="flex-col items-start gap-0"><CardTitle>Repeating Trade Pattern <EvidenceTag sources={data.sources} of="trades" /> <InfoTip>Trade sizes rounded to two significant digits. The most frequent size and trades within ±{pct(methodology.repeatBand, 0)} of it are highlighted as repeats.</InfoTip></CardTitle><CardDescription>Sampled trade sizes, repeats highlighted.</CardDescription></CardHeader>
      <CardContent className="mt-2">
        {series.length === 0 ? <Empty className="h-[160px]">No trades returned for this pool.</Empty> : (
          <>
            {size != null && <p className="mb-1.5 flex flex-wrap items-center gap-x-2 text-[12.5px]"><span className="flex items-center gap-1.5 font-semibold"><span className="h-0 w-4 border-t border-dashed border-foreground" />Repeating trades: ~{usd(size)}</span><span className="text-muted-foreground">{repeated} trades, {pct(share, 0)} of count</span></p>}
            <ResponsiveContainer width="100%" height={150}>
              <BarChart data={series} margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
                <XAxis dataKey="t" tickFormatter={(t) => time(t)} tick={{ fill: '#93a89d', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={40} />
                <YAxis tickFormatter={(v) => usd(v, 0)} tick={{ fill: '#93a89d', fontSize: 11 }} axisLine={false} tickLine={false} width={50} scale="sqrt" />
                <ChartTooltip {...chartTooltipAppearance} labelFormatter={(t) => dateTime(t as number)} formatter={(value) => [usd(value as number), 'Trade size']} />
                {size != null && <ReferenceLine y={size} stroke="#eef5f1" strokeDasharray="3 3" />}
                <Bar isAnimationActive={false} dataKey="usd">{series.map((row, index) => <Cell key={index} fill={row.repeat ? '#2ee38b' : '#1a5a3a'} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function ExitGauge({ data }: { data: AutopsyData }) {
  const { level, reserveUsd, holderValueUsd, holderBasis, text, positionBands } = data.exit;
  const positionScale = data.read.visual.exit;
  return (
    <Card id="exit-capacity" tabIndex={-1} className="h-full scroll-mt-16 focus-visible:outline-2 focus-visible:outline-primary">
      <CardHeader className="flex-col items-start gap-0"><CardTitle>Exit Capacity {data.meta.snapshotId != null && reserveUsd != null && <EvidenceTag sources={data.sources} of="reserve" detail="pool reserve" />} <InfoTip>Holder position against the pool reserve. An estimate by reserve, not an execution guarantee or slippage simulation.</InfoTip></CardTitle><CardDescription>Holder estimate and Token Screener reference position against the same pool reserve.</CardDescription></CardHeader>
      <CardContent className="mt-1">
        <Finding kind={level === 'Unknown' ? 'caveat' : level === 'High' ? 'finding' : 'risk'} size="sm" label="What this means for position size" className="mb-3"><Marked text={text} /></Finding>
        {positionScale && <ExitPositionScale exit={positionScale} reserve={reserveUsd} holderUsd={holderValueUsd} bands={positionBands} />}
        <p className="mt-2 text-xs text-muted-foreground"><Marked text={holderBasis} /></p>
      </CardContent>
    </Card>
  );
}

/**
 * The two sources on this page, said once at the top: what is stored at the snapshot and decides the state, and what
 * was read from CoinGecko when the page opened. Every line comes from the API; each block below carries its own tag.
 */
/**
 * The finding this page was opened from: its snapshot and move, and whether a move was recorded after it. Generated
 * on the server; the buttons open the newest observation and keep the pinned reading one click away.
 */
function PinBar({ pin, mint }: { pin: NonNullable<AutopsyData['pin']>; mint: string }) {
  // A newer snapshot exists: the latest observation is one click away. On the newest snapshot the page already is it.
  const older = pin.latestId != null && pin.latestId !== pin.snapshotId;
  return (
    <section aria-label="Pinned finding" className={cn('panel flex flex-wrap items-center gap-3 px-4 py-2.5', !pin.current && 'border-declining/45')}>
      <Pin className={cn('size-4 shrink-0', pin.current ? 'text-primary' : 'text-declining')} />
      <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-foreground/85">
        {pin.text.map((line) => <Marked key={line} text={line} />)}
      </p>
      {older && <Button variant="outline" size="sm" asChild><Link to={`/autopsy/${mint}`}>Open latest observation</Link></Button>}
    </section>
  );
}

function SourcesBar({ data }: { data: AutopsyData }) {
  const { sources } = data;
  const [stored, second, diff] = sources.text;
  return (
    <section aria-label="Data sources" className="panel grid gap-2 px-4 py-2.5 text-[12px] md:grid-cols-2">
      <p className="flex min-w-0 items-start gap-2"><SourceTag kind="snapshot" at={sources.snapshotAt} /><span className="text-foreground/80"><Marked text={stored} /></span></p>
      {second && (sources.archived && !sources.kept
        ? <Finding kind="caveat" size="sm" label="Stored snapshot"><Marked text={second} /></Finding>
        : <p className="flex min-w-0 items-start gap-2"><EvidenceTag sources={sources} of="trades" /><span className="text-foreground/80"><Marked text={second} /></span></p>)}
      {diff && <Finding kind="caveat" size="sm" className="md:col-span-2" label="Two signal counts"><Marked text={diff} /></Finding>}
    </section>
  );
}

function EvidenceLog({ data }: { data: AutopsyData }) {
  const tone: Record<string, string> = {
    'State Transition': 'bg-declining/20 text-declining', 'Liquidity Remove': 'bg-zombie/20 text-zombie', 'Liquidity Add': 'bg-alive/20 text-alive', 'Reserve Change': 'bg-muted text-foreground/80',
    'Large Sell': 'bg-zombie/20 text-zombie', 'Large Buy': 'bg-alive/20 text-alive',
  };
  return (
    <Card className="h-full">
      <CardHeader className="flex-col items-start gap-0"><CardTitle>Evidence Log <InfoTip>Transitions recorded by Token Pulse, liquidity changes and the largest trades of the sample, each with its source.</InfoTip></CardTitle><CardDescription>Key on-chain and market events for ${data.token.symbol.toUpperCase()} (latest first).</CardDescription></CardHeader>
      <CardContent className="mt-1">
        <Table>
          <TableHeader><TableRow><TableHead>Time (UTC)</TableHead><TableHead>Event</TableHead><TableHead>Details</TableHead><TableHead>Source</TableHead></TableRow></TableHeader>
          <TableBody>
            {data.evidence.map((item, index) => (
              <TableRow key={index}>
                <TableCell>{dateTime(item.at)}</TableCell>
                <TableCell><span className={cn('rounded px-2 py-0.5 text-[11.5px] font-medium', tone[item.kind])}>{item.kind}</span></TableCell>
                <TableCell className={item.kind === 'State Transition' || item.kind === 'Reserve Change' ? 'min-w-[220px] whitespace-normal leading-relaxed' : 'max-w-[300px] truncate'} title={item.detail}><Marked text={item.detail} /></TableCell>
                <TableCell>{item.url ? <a href={item.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-primary">{item.source} <ArrowUpRight className="size-3.5" /></a> : <span className="inline-flex items-center gap-1"><Activity className="size-3.5 text-primary" />{item.source}</span>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

const tokenSections = [
  ['who-trades', 'Trades'], ['liquidity-pulse', 'Liquidity'], ['state-outcome', ''],
  ['state-hold', 'State'], ['wallet-map', 'Wallet map'], ['status-timeline', 'Lifecycle story'],
  ['pool-depth', 'Pool'], ['category-map', 'Rank'], ['evidence', 'Evidence'],
  ['token-evidence', 'Rule audit'], ['watch-grade', 'Watch grade'], ['exit-capacity', 'Exit Capacity'],
] as const;

function TokenSectionNav({ hours, state, hasWatch }: { hours: number; state: string; hasWatch: boolean }) {
  const nav = useRef<HTMLElement>(null);
  const { hash } = useLocation();
  const [current, setCurrent] = useState<string>(tokenSections[0][0]);
  useEffect(() => {
    const bar = nav.current;
    if (!bar) return;
    const update = () => {
      const threshold = bar.getBoundingClientRect().bottom + 16;
      // Near the document end, a linked section can be fully visible without reaching the sticky bar.
      const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      if (atBottom) {
        const linked = tokenSections.find(([id]) => hash === `#${id}`);
        const top = linked ? document.getElementById(linked[0])?.getBoundingClientRect().top : undefined;
        if (linked && top !== undefined && top > threshold && top < window.innerHeight) {
          setCurrent(linked[0]);
          return;
        }
      }
      const active = tokenSections.findLast(([id]) => {
        const section = document.getElementById(id);
        return section?.getClientRects().length && section.getBoundingClientRect().top <= threshold;
      });
      setCurrent(active?.[0] ?? tokenSections[0][0]);
    };
    window.addEventListener('scroll', update, { passive: true });
    const resize = new ResizeObserver(update);
    if (bar.parentElement) resize.observe(bar.parentElement);
    update();
    return () => {
      window.removeEventListener('scroll', update);
      resize.disconnect();
    };
  }, [hasWatch, hash]);
  useEffect(() => {
    const bar = nav.current;
    const active = bar?.querySelector<HTMLElement>('[aria-current="location"]');
    if (!bar || !active) return;
    const bounds = bar.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    if (item.left < bounds.left || item.right > bounds.right) {
      bar.scrollLeft += item.left - bounds.left - 12;
    }
  }, [current]);
  return (
    <nav ref={nav} aria-label="This token over time" className="token-section-nav sticky z-20 -mx-3 flex gap-2 overflow-x-auto border-b bg-background px-3 py-1 [scrollbar-width:none] sm:-mx-5 sm:px-5 lg:hidden">
      {tokenSections.filter(([id]) => id !== 'watch-grade' || hasWatch).map(([id, label]) => (
        <Link key={id} to={`#${id}`} aria-current={id === current ? 'location' : undefined}
          className="flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-full border px-3 text-xs whitespace-nowrap text-muted-foreground aria-[current=location]:border-primary/60 aria-[current=location]:bg-primary/10 aria-[current=location]:text-primary">
          {label || `${hours}h ${state}`}
        </Link>
      ))}
    </nav>
  );
}

export function Autopsy() {
  const { mint } = useParams();
  const [params] = useSearchParams();
  const snapshot = params.get('snapshot') || undefined;
  const pinnedMove = params.get('move') || undefined;
  const { hash } = useLocation();
  const watching = useWatchlist().includes(mint ?? '');
  const [watchError, setWatchError] = useState(false);
  const tokens = useTokenIndex();
  const [tokenShareMint, setTokenShareMint] = useState<string>();
  const { data, error, isLoading, isFetching, refetch } = useAutopsy(mint, snapshot, pinnedMove);
  if (!mint) {
    const pick = [...(tokens.data?.tokens ?? [])].filter((row) => row.trendingRank != null).sort((a, b) => b.score - a.score || (b.metrics.volume.h24 ?? 0) - (a.metrics.volume.h24 ?? 0))[0];
    if (pick) return <Navigate to={`/autopsy/${pick.mint}${hash}`} replace />;
    if (tokens.isFetching) return <LoadingPanel className="mt-10" title="Finding a token to inspect…" detail="Checking the latest snapshot for trending tokens with Zombie signals." />;
    if (tokens.error) return <Empty className="mt-10 h-[300px]"><div className="space-y-3"><p>{tokens.error.message}</p><Button variant="outline" onClick={() => void tokens.refetch()}>Retry loading tokens</Button></div></Empty>;
    return <Empty className="mt-10 h-[300px]">No trending tokens in the snapshot yet.</Empty>;
  }
  return (
    <div className="autopsy-layout flex min-w-0 flex-col gap-3">
      {data && <TokenSectionNav key={mint} hours={data.outcome.hours} state={data.token.state} hasWatch={!!data.watch} />}
      <PageHeader question={screenQuestion.autopsy} art={{ from: 'Pool & trades', to: 'Why this state' }} title="Token Autopsy" description="Trace one token’s move to the rule that fired, the wallets that traded around it and the reserve behind an exit."
        jump={data ? { to: '#evidence', label: 'See the evidence' } : undefined}>
        {snapshot && !data?.pin && data?.meta.snapshotId !== undefined && <Button variant="outline" asChild><Link to={`/autopsy/${mint}`}>Open latest observation</Link></Button>}
      </PageHeader>
      {watchError && <p role="status">Could not update the Watchlist in this browser.</p>}
      {error && !data && !isFetching && <Empty className="h-[200px]"><div className="space-y-3"><p>{error instanceof TypeError ? 'The token API could not be reached.' : error.message}</p><Button variant="outline" onClick={() => void refetch()}>Retry Token Autopsy</Button></div></Empty>}
      {isLoading && <LoadingPanel key={mint} className="min-h-[400px]" title="Loading Token Autopsy…" detail="Reading pool trades, candles and holder data for the evidence and Exit Capacity." />}
      {data && (
        <>
          <TokenStrip data={data} onShare={() => setTokenShareMint(mint)} watching={watching} onWatch={() => setWatchError(!toggleWatch(mint))} />
          {data.pin && <PinBar pin={data.pin} mint={data.token.mint} />}
          <DecisionStrip data={data} />
          <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <WalletMap data={data} />
            <LifecycleStory data={data} />
          </div>
          <div className="grid min-w-0 gap-3 xl:grid-cols-2">
            <PoolDepthCard depth={data.depth} action={data.depth.mainReserve ? <TokenFindingShare label="Share pool depth" topic="depth"
              mint={mint} symbol={data.token.symbol} snapshotId={data.meta.snapshotId} move={data.pin?.move?.at} /> : undefined} />
            <CategoryMapCard category={data.category} />
          </div>
          <h2 id="evidence" className="scroll-mt-16 px-1 pt-2 text-[15px] font-semibold">Evidence</h2>
          <MoreSection title="Wallets of the trade window" hint="Bought, sold, net and holder rank of the busiest wallets" anchors={['#top-traders']} defaultOpen>
            <TopTradersCard key={mint} data={data} />
          </MoreSection>
          <MoreSection title={`Rule audit: why ${data.token.state}`} hint="Signals against cutoffs · distance to the next state · Golden checks" anchors={['#token-evidence', '#margins', '#state-margins', '#golden-stage', '#golden-over-time', '#watch-grade']} defaultOpen>
            <RuleAudit key={mint} data={data} />
            <MarginsCard margins={data.margins} />
            {data.golden && <div id="golden-stage" className="scroll-mt-16">
              {!!data.golden.entries?.of && <div className="mb-2 flex justify-end"><TokenFindingShare label="Share Golden checks" topic="golden"
                mint={mint} symbol={data.token.symbol} snapshotId={data.meta.snapshotId} move={data.pin?.move?.at} /></div>}
              <GoldenLadder golden={data.golden} className="panel border-0 p-4" />
            </div>}
            <WatchPanel data={data} />
          </MoreSection>
          <MoreSection title={data.lastMove ? 'The move and the market around it' : 'The state and its sources'} hint={data.lastMove ? 'The rule that fired · before, at and after · what changed in the market' : 'Sources of this reading'} anchors={['#move-verdict', '#move-questions', '#market-change']}>
            <MoveVerdict data={data} onShare={() => setTokenShareMint(mint)} />
            <SourcesBar data={data} />
            {data.questions && <MoveQuestions data={data} />}
          </MoreSection>
          <MoreSection title="Trading structure, pools and durability" hint="Who made the volume before and after · which pool · how long the state held · repeated trades" anchors={['#trading-structure', '#pool-migration', '#state-durability']}>
            {poolsMatter(data.poolActivity)
              ? <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]"><PoolMigration activity={data.poolActivity} sources={data.sources} /><TradingStructure structure={data.structure} signals={data.token.signals} sample={data.sample?.signals} sources={data.sources} moved={!!data.lastMove} /></div>
              : <><TradingStructure structure={data.structure} signals={data.token.signals} sample={data.sample?.signals} sources={data.sources} moved={!!data.lastMove} /><PoolStatus activity={data.poolActivity} pool={data.token.pool} /></>}
            <DurabilityCard durability={data.durability} />
            <Repeating data={data} />
          </MoreSection>
          <MoreSection title="Liquidity, depth and exit" hint="Liquidity Flow · volume against the reserve · Exit Capacity · holders" anchors={['#liquidity-flow', '#exit-capacity', '#holders']}>
            <div id="liquidity-flow" className="grid scroll-mt-16 grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
              <FlowDetail flow={data.liquidityFlow} className="panel border-0 p-4" />
              <VolumeLiquidity data={data} />
            </div>
            <ExitGauge data={data} />
            {data.holdersHistory.length > 1 && <div id="holders" className="scroll-mt-16"><HoldersCard data={data} /></div>}
          </MoreSection>
          <MoreSection title="Evidence log" hint="Transitions, liquidity events and the largest trades, each with its source" anchors={['#evidence-log']} id="evidence-log">
            <EvidenceLog data={data} />
          </MoreSection>
          <Attribution asOf={data.meta.asOf} />
        </>
      )}
      <TokenShareDialog mint={mint} symbol={data?.token.symbol} snapshotId={data?.meta.snapshotId} move={data?.pin?.move?.at} open={tokenShareMint === mint} onOpenChange={(open) => setTokenShareMint(open ? mint : undefined)} />
    </div>
  );
}
