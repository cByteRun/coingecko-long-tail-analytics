import { LoadingPanel } from '@/components/loading';
import { toggleWatch, useWatchlist } from '@/lib/saved';
import { useState } from 'react';
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router';
import { Activity, ArrowUpRight, BarChart3, Copy, Droplet, FileText, Repeat, ArrowRight, Sparkles, Star, Users } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, Cell, ComposedChart, Line, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import type { Autopsy as AutopsyData, Signal, State } from '@shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Attribution, Empty, Finding, InfoTip, PageHeader, StateBadge, stateColor, stateIcon, Marked, chartTooltipAppearance } from '@/components/common';
import { useAutopsy, useTokens } from '@/lib/api';
import { age, count, date, dateTime, day, pct, price, shortAddress, time, usd } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ExitPositionScale, LifecycleReadCard } from '@/components/read';
import { ShareDialog, TokenShareDialog } from './ShareDialog';
import { GradeChip, GradedAvatar, LensChecks, LensStandouts, grades } from '@/components/watch';
import { useResearch } from '@/lib/api';

const signalIcon: Record<Signal['key'], typeof Repeat> = { repetition: Repeat, cycling: Activity, concentration: Users, turnover: Droplet, noExpansion: BarChart3 };
const signalTone = ['border-alive/40 bg-alive/10', 'border-zombie/40 bg-zombie/10', 'border-alive/40 bg-alive/10', 'border-declining/40 bg-declining/10', 'border-dormant/40 bg-dormant/10'];

function Metric({ label, value, change, suffix }: { label: string; value: string; change: number | null; suffix?: string }) {
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <p className="text-[12px] text-foreground/75">{label}</p>
      <p className="mt-0.5 text-[18px] leading-tight font-bold num">{value}</p>
      <p className={cn('mt-0.5 text-[12.5px] num', change == null ? 'text-muted-foreground' : change >= 0 ? 'text-alive' : 'text-zombie')}>
        {change == null ? '—' : `${change >= 0 ? '▲ ' : '▼ '}${pct(Math.abs(change))}`} {suffix && <span className="text-[11px]">{suffix}</span>}
      </p>
    </div>
  );
}

function TokenStrip({ data }: { data: AutopsyData }) {
  const { token } = data;
  const [copied, setCopied] = useState(false);
  const Icon = stateIcon[token.state];
  return (
    <section className="panel flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3 xl:flex-nowrap">
      <GradedAvatar image={token.image} mint={token.mint} symbol={token.symbol} grade={data.watch?.grade} size={56} />
      <div className="min-w-0">
        <p className="flex items-center gap-3"><span className="truncate text-[24px] leading-tight font-bold">{token.name.slice(0, 18)}</span>
          <button type="button" className="flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[14px] font-semibold cursor-pointer" onClick={async () => { await navigator.clipboard.writeText(token.mint); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>
            ${token.symbol.toUpperCase()} <Copy className="size-3.5" />{copied && <span className="text-[11px] text-primary">copied</span>}
          </button></p>
        <p className="mt-1 text-[12.5px] text-foreground/75">{token.sector === 'Unclassified' ? 'Token' : token.sector === 'Meme' ? 'Memecoin' : token.sector} · Launched {date(token.poolCreatedAt)} ({age(token.poolCreatedAt).split(' ')[0]} ago)</p>
      </div>
      <div className="flex shrink-0 items-center gap-2.5 rounded-lg border px-3 py-2" style={{ borderColor: `color-mix(in srgb, ${stateColor[token.state]} 50%, transparent)`, background: `color-mix(in srgb, ${stateColor[token.state]} 10%, transparent)` }}>
        <Icon className="size-5" style={{ color: stateColor[token.state] }} />
        <span><span className="flex items-center gap-1.5 text-[15px] font-semibold">{token.state}{data.watch?.grade && <GradeChip grade={data.watch.grade} />}</span><span className="block text-[12px] text-foreground/80" title={data.glossary[token.state].text}>{data.glossary[token.state].tag}</span></span>
      </div>
      <div className="grid min-w-0 basis-full grid-cols-2 gap-x-4 gap-y-3 border-white/10 sm:grid-cols-5 2xl:flex-1 2xl:border-l 2xl:pl-5">
        <Metric label="Price" value={price(token.metrics.priceUsd)} change={data.priceChange7d} suffix="(7D)" />
        <Metric label="Market Cap" value={usd(token.metrics.marketCapUsd ?? token.metrics.fdvUsd)} change={data.marketCapChange7d} suffix="(7D)" />
        <Metric label="24h Volume" value={usd(token.metrics.volume.h24)} change={data.volumeChange} />
        <Metric label="Liquidity" value={usd(token.metrics.reserveUsd)} change={data.reserveChange} />
        <Metric label="Holders" value={count(data.info.holders)} change={data.holdersChange} />
      </div>
      <div className="hidden h-[64px] w-[170px] shrink-0 2xl:block">
        <p className="text-[12px] text-foreground/80">Price (7D)</p>
        <ResponsiveContainer width="100%" height={50}>
          <AreaChart data={data.candles}>
            <defs><linearGradient id="p7" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={(data.priceChange7d ?? 0) >= 0 ? '#27e38a' : '#f0566b'} stopOpacity={0.4} /><stop offset="1" stopColor="#f0566b" stopOpacity={0} /></linearGradient></defs>
            <YAxis hide domain={['auto', 'auto']} />
            <Area isAnimationActive={false} dataKey="c" stroke={(data.priceChange7d ?? 0) >= 0 ? '#27e38a' : '#f0566b'} fill="url(#p7)" strokeWidth={1.5} />
          </AreaChart>
        </ResponsiveContainer>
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
    wallets: ['#token-evidence', 'Key Evidence'], buyers: ['#token-evidence', 'Key Evidence'],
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
      </div>
      <div className="min-w-0 lg:border-l lg:border-white/10 lg:pl-4">
        <p className="text-[13px] font-semibold">What makes it interesting</p>
        {lens.standouts.length > 0 && <p className="mt-1 text-[12.5px] leading-relaxed text-foreground/85"><Marked text={lens.interest} /></p>}
        <div className="mt-2"><LensStandouts lens={lens} /></div>
        <p className="mt-2 text-[11px] text-muted-foreground">Ranks compare {symbol} with the snapshot's CoinGecko trending tokens{lens.trending ? '' : ', which it is not part of'}.</p>
      </div>
    </section>
  );
}

function WhyPanel({ data }: { data: AutopsyData }) {
  const { token } = data;
  const hits = token.signals.filter((signal) => signal.hit);
  const evidence = (hits.length ? hits : token.signals.filter((signal) => signal.value != null)).slice(0, 4);
  return (
    <section id="token-evidence" className="signal-enter panel-glow grid scroll-mt-16 gap-6 px-6 py-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <h2 className="flex items-center gap-3 text-[25px] leading-tight font-bold"><Sparkles className="size-7 shrink-0 text-primary" /><span>Why is ${token.symbol.toUpperCase()}{token.state === 'Alive' || token.state === 'Unknown' ? ' ' : ' a '}<span style={{ color: stateColor[token.state] }}>{token.state}</span>?</span></h2>
        <p className="mt-2.5 text-[14.5px] leading-relaxed text-foreground/85"><Marked text={data.narrative.why} /></p>
      </div>
      <div className="border-white/10 lg:border-l lg:pl-6">
        <p className="mb-2 text-[16px] font-semibold">Key Evidence</p>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {evidence.map((signal, index) => {
            const Icon = signalIcon[signal.key];
            return (
              <div key={signal.key} className={cn('signal-enter signal-card flex min-h-[52px] items-center gap-2.5 rounded-lg border px-3 py-2 text-[13px] leading-snug font-medium', signal.hit ? signalTone[index % signalTone.length] : 'border-border bg-background/40')} title={signal.evidence}>
                <Icon className="size-5 shrink-0" /><span><Marked text={signal.evidence} /></span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Timeline({ data }: { data: AutopsyData }) {
  const items = data.timeline.slice(-4);
  return (
    <Card id="status-timeline" className="h-full scroll-mt-16">
      <CardHeader className="flex-col items-start gap-0"><CardTitle>Status Timeline <InfoTip>Launch time of the pool, the first state Token Pulse recorded and every later transition between snapshots. Below: the metrics the lifecycle rules read, from the observation before the latest move and the one at it.</InfoTip></CardTitle><CardDescription>Lifecycle state transitions for ${data.token.symbol.toUpperCase()}.</CardDescription></CardHeader>
      <CardContent className="mt-4">
        <div className="relative grid" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
          <div className="absolute top-[52px] right-[12%] left-[12%] h-[3px] rounded-full" style={{ background: `linear-gradient(90deg, ${items.map((item) => item.state === 'Launch' ? '#27e38a' : stateColor[item.state as State]).join(',')})` }} />
          {items.map((item, index) => {
            const color = item.state === 'Launch' ? '#27e38a' : stateColor[item.state as State];
            return (
              <div key={index} className="relative flex flex-col items-center gap-3 text-center">
                <span className="rounded-full border px-4 py-1 text-[14px] font-semibold" style={{ borderColor: color, background: `color-mix(in srgb, ${color} 18%, transparent)` }}>{item.state}</span>
                <span className="z-10 grid size-5 place-items-center rounded-full border-2 bg-background" style={{ borderColor: color }}><span className="size-2 rounded-full" style={{ background: color }} /></span>
                <span className="text-[12.5px] leading-tight">{day(item.at)}<br />{time(item.at)}</span>
              </div>
            );
          })}
        </div>
        {data.lastMove && (
          <div className="mt-5 border-t pt-3">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-semibold">What changed at the last move
              <span className="font-normal text-muted-foreground">{data.lastMove.from} → {data.lastMove.to} · {dateTime(data.lastMove.at)} UTC</span></p>
            {!!data.lastMove.changes?.length && (
              <table className="mt-2 w-full text-[12.5px]">
                <thead><tr className="text-[11px] text-muted-foreground"><th className="text-left font-normal">Metric</th><th className="text-right font-normal">Before</th><th className="text-right font-normal">At the move</th></tr></thead>
                <tbody>
                  {data.lastMove.changes.map((row) => (
                    <tr key={row.label} className="border-t border-border/50"><td className="py-1 text-foreground/85">{row.label}</td><td className="py-1 text-right text-muted-foreground num">{row.before}</td><td className="py-1 text-right font-semibold num">{row.after}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
            {data.lastMove.reason && <Finding kind="change" size="sm" label={`Why it moved to ${data.lastMove.to}`} className="mt-2"><Marked text={data.lastMove.reason} /></Finding>}
          </div>
        )}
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

function Wallets({ data }: { data: AutopsyData }) {
  const { top, top5Share, top5Volume } = data.wallets;
  const ring = [{ value: top5Share ?? 0 }, { value: 1 - (top5Share ?? 0) }];
  return (
    <Card className="h-full">
      <CardHeader className="flex-col items-start gap-0"><CardTitle>Wallet Concentration <InfoTip>Share of USD volume by sender wallet in the last {data.trades.count} trades of the main pool (CoinGecko pool trades).</InfoTip></CardTitle><CardDescription>Trading volume by wallet ({data.trades.window}).</CardDescription></CardHeader>
      <CardContent className="mt-1 grid items-center gap-3 min-[480px]:grid-cols-[130px_minmax(0,1fr)]">
        {top.length === 0 ? <Empty className="col-span-2 h-[150px]">No trades returned for this pool.</Empty> : (
          <>
            <div className="relative h-[130px] w-[130px]">
              <ResponsiveContainer><PieChart><Pie isAnimationActive={false} data={ring} dataKey="value" innerRadius={48} outerRadius={62} stroke="none" startAngle={90} endAngle={-270}><Cell fill="#27e38a" /><Cell fill="#16301f" /></Pie></PieChart></ResponsiveContainer>
              <div className="absolute inset-0 grid place-items-center text-center"><div><p className="text-[22px] font-bold num">{pct(top5Share)}</p><p className="text-[11px] leading-tight">of volume<br />(Top 5)</p></div></div>
            </div>
            <table className="text-[12.5px]">
              <thead><tr className="text-[11.5px] text-foreground/80"><th className="text-left font-normal">Wallet (Top 5)</th><th className="text-right font-normal">Volume</th><th className="text-right font-normal">Share</th></tr></thead>
              <tbody>
                {top.map((row) => (
                  <tr key={row.wallet}><td className="py-[3px]"><a href={`https://solscan.io/account/${row.wallet}`} target="_blank" rel="noreferrer" className="font-mono text-[12px] hover:text-primary">{shortAddress(row.wallet)}</a></td><td className="text-right num">{usd(row.volume)}</td><td className="text-right num">{pct(row.share)}</td></tr>
                ))}
                <tr className="bg-primary/12 font-semibold"><td className="rounded-l px-1 py-1">Top 5 Total</td><td className="text-right num">{usd(top5Volume)}</td><td className="rounded-r pr-1 text-right num">{pct(top5Share)}</td></tr>
              </tbody>
            </table>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Repeating({ data }: { data: AutopsyData }) {
  const { size, count: repeated, share, series } = data.repeating;
  return (
    <Card className="h-full">
      <CardHeader className="flex-col items-start gap-0"><CardTitle>Repeating Trade Pattern <InfoTip>Trade sizes rounded to two significant digits. The most frequent size and trades within ±5% of it are highlighted as repeats.</InfoTip></CardTitle><CardDescription>Sampled trade sizes, repeats highlighted.</CardDescription></CardHeader>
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
      <CardHeader className="flex-col items-start gap-0"><CardTitle>Exit Capacity <InfoTip>Holder position against the pool reserve. An estimate by reserve, not an execution guarantee or slippage simulation.</InfoTip></CardTitle><CardDescription>Holder estimate and Token Screener reference position against the same pool reserve.</CardDescription></CardHeader>
      <CardContent className="mt-1">
        <Finding kind={level === 'Unknown' ? 'caveat' : level === 'High' ? 'finding' : 'risk'} size="sm" label="What this means for position size" className="mb-3"><Marked text={text} /></Finding>
        {positionScale && <ExitPositionScale exit={positionScale} reserve={reserveUsd} holderUsd={holderValueUsd} bands={positionBands} />}
        <p className="mt-2 text-xs text-muted-foreground"><Marked text={holderBasis} /></p>
        {data.exit.trend && (
          <div className="mt-3 rounded-lg border bg-background/50 px-3 py-2">
            <p className="flex flex-wrap items-center gap-2 text-[12.5px] font-semibold">Exit over time
              <span className="font-normal text-muted-foreground">{usd(data.exit.trend.positionUsd)} {data.exit.trend.basis === 'holder' ? 'holder estimate' : 'reference position'}</span></p>
            <div className="mt-1.5 grid grid-cols-2 gap-2 text-[12px]">
              {([['Then', data.exit.trend.before, dateTime(data.exit.trend.at) + ' UTC'], ['Now', data.exit.trend.now, data.meta.asOf ? dateTime(data.meta.asOf) + ' UTC' : 'Live']] as const).map(([label, side, at]) => (
                <div key={label} className="rounded-md border px-2 py-1.5">
                  <p className="text-muted-foreground">{label} · {at}</p>
                  <p className="num"><b>{pct(side.share)}</b> of {usd(side.reserveUsd)} · <span className="font-semibold">{side.level}</span></p>
                </div>
              ))}
            </div>
            <p className="mt-1.5 text-[12px] text-foreground/85"><Marked text={data.exit.trend.text} /></p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function EvidenceLog({ data }: { data: AutopsyData }) {
  const tone: Record<string, string> = {
    'State Transition': 'bg-declining/20 text-declining', 'Liquidity Remove': 'bg-zombie/20 text-zombie', 'Liquidity Add': 'bg-alive/20 text-alive',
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
                <TableCell className={item.kind === 'State Transition' ? 'min-w-[220px] whitespace-normal leading-relaxed' : 'max-w-[300px] truncate'} title={item.detail}><Marked text={item.detail} /></TableCell>
                <TableCell>{item.url ? <a href={item.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-primary">{item.source} <ArrowUpRight className="size-3.5" /></a> : <span className="inline-flex items-center gap-1"><Activity className="size-3.5 text-primary" />{item.source}</span>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function Summary({ data }: { data: AutopsyData }) {
  const { token, lastMove, snapshotScore, trades, exit } = data;
  const signals = data.read.visual.signals;
  const hasState = token.state !== 'Unknown';
  const outlook = data.summary[2]?.text;
  const [peerFilter, peerValue, peerLabel] = token.sector !== 'Unclassified'
    ? ['sector', token.sector, `Compare ${token.sector} tokens`]
    : token.launchpad !== 'Direct DEX'
      ? ['launchpad', token.launchpad, `Compare ${token.launchpad} launches`]
      : ['state', token.state, `Compare ${token.state} tokens`];
  const exitTone = { High: 'text-alive', Medium: 'text-declining', Low: 'text-zombie', Unknown: 'text-muted-foreground' }[exit.level];
  return (
    <Card aria-labelledby="analyst-summary" className="panel-glow signal-enter border-primary/45 shadow-[0_14px_48px_-30px_var(--primary)]">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3 border-b border-primary/15 pb-3">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-primary"><FileText className="size-4" /> Analyst Summary</p>
          <h2 id="analyst-summary" className="mt-1 text-xl font-semibold text-foreground">${token.symbol.toUpperCase()} at a glance</h2>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link to={`/screener?${new URLSearchParams({ [peerFilter]: peerValue })}`}>
            <BarChart3 /> {peerLabel} <ArrowRight />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="grid gap-3 pt-3 lg:grid-cols-3">
        <div className="flex flex-col gap-2 rounded-lg border bg-background/55 p-3">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Activity className="size-4 text-primary" /> Latest state</h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {lastMove && <><StateBadge state={lastMove.from} /><ArrowRight className="size-3 text-muted-foreground" /><StateBadge state={lastMove.to} /></>}
            {!lastMove && <StateBadge state={token.state} />}
          </div>
          {lastMove && <p className="text-xs text-muted-foreground">Last recorded move · {dateTime(lastMove.at)} UTC</p>}
          <p className="whitespace-normal text-xs leading-relaxed"><Marked text={token.reason || token.why} /></p>
          <Link to="#status-timeline" className="mt-auto inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">View timeline <ArrowRight className="size-3" /></Link>
        </div>
        <div className="flex flex-col gap-2 rounded-lg border bg-background/55 p-3">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><BarChart3 className="size-4 text-primary" /> Zombie signals</h3>
          {hasState && signals ? (
            <>
              <p className="text-2xl font-semibold num">{snapshotScore} <span className="text-xs font-normal text-muted-foreground">of {signals.total} at the snapshot</span></p>
              <div aria-hidden="true" className="flex gap-1">
                {signals.items.map(({ key }, index) => <span key={key} className={cn('h-1.5 flex-1 rounded-full', index < snapshotScore ? 'bg-primary' : 'bg-white/10')} />)}
              </div>
              {!!trades.count && <p className="text-xs text-muted-foreground">Trade sample · <strong className="text-foreground">{token.score} of {signals.total}</strong> · {count(trades.count)} trades</p>}
            </>
          ) : <p className="text-xs text-muted-foreground">Snapshot signal count unavailable.</p>}
          <Link to="#token-evidence" className="mt-auto inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">Inspect evidence <ArrowRight className="size-3" /></Link>
        </div>
        <div className="flex flex-col gap-2 rounded-lg border bg-background/55 p-3">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Droplet className="size-4 text-primary" /> Holder position vs. reserve</h3>
          <div className="flex flex-wrap items-baseline gap-2">
            <strong className="text-2xl num">{pct(exit.shareOfReserve)}</strong>
            <span className={cn('rounded-full border border-current px-2 py-0.5 text-xs font-semibold', exitTone)}>{exit.level} capacity</span>
          </div>
          {exit.shareOfReserve != null && <p className="text-xs text-muted-foreground">{usd(exit.holderValueUsd)} holder estimate · {usd(exit.reserveUsd)} pool reserve</p>}
          <p className="text-xs text-muted-foreground"><Marked text={exit.holderBasis} /> · Estimate by reserve.</p>
          <Link to="#exit-capacity" className="mt-auto inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">Compare positions <ArrowRight className="size-3" /></Link>
        </div>
        {data.watch && <div className={cn('flex flex-col gap-2 rounded-lg border bg-background/55 p-3 lg:col-span-3 lg:flex-row lg:items-start lg:gap-5', data.watch.grade === 'Golden' && 'border-[#f5c84c]/40')}>
          <div className="min-w-0 lg:w-1/2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Sparkles className="size-4 text-primary" /> Watch grade {data.watch.grade ? <GradeChip grade={data.watch.grade} /> : <span className="font-normal">not graded</span>}
              <span className="font-normal num">· {data.watch.checks.filter((check) => check.met).length} of {data.watch.checks.length} Golden checks</span></h3>
            <p className="mt-1.5 text-xs leading-relaxed"><Marked text={data.watch.reason} /></p>
          </div>
          <div className="min-w-0 lg:w-1/2">
            <h3 className="text-xs font-semibold text-muted-foreground">Key insight</h3>
            <p className="mt-1.5 text-xs leading-relaxed"><Marked text={data.watch.interest} /></p>
            <Link to="#watch-grade" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">See ranks and checks <ArrowRight className="size-3" /></Link>
          </div>
        </div>}
        {outlook && <Finding size="sm" label="What to watch" className="lg:col-span-3"><Marked text={outlook} /></Finding>}
      </CardContent>
    </Card>
  );
}

export function Autopsy() {
  const { mint } = useParams();
  const [params] = useSearchParams();
  const snapshot = params.get('snapshot') || undefined;
  const { hash } = useLocation();
  const watching = useWatchlist().includes(mint ?? '');
  const [watchError, setWatchError] = useState(false);
  const tokens = useTokens();
  const research = useResearch();
  const [marketShare, setMarketShare] = useState(false);
  const [tokenShareMint, setTokenShareMint] = useState<string>();
  const { data, error, isLoading, isFetching, refetch } = useAutopsy(mint, snapshot);
  if (!mint) {
    const pick = [...(tokens.data?.tokens ?? [])].filter((row) => row.trendingRank != null).sort((a, b) => b.score - a.score || (b.metrics.volume.h24 ?? 0) - (a.metrics.volume.h24 ?? 0))[0];
    if (pick) return <Navigate to={`/autopsy/${pick.mint}${hash}`} replace />;
    if (tokens.isFetching) return <LoadingPanel className="mt-10" title="Finding a token to inspect…" detail="Checking the latest snapshot for trending tokens with Zombie signals." />;
    if (tokens.error) return <Empty className="mt-10 h-[300px]"><div className="space-y-3"><p>{tokens.error.message}</p><Button variant="outline" onClick={() => void tokens.refetch()}>Retry loading tokens</Button></div></Empty>;
    return <Empty className="mt-10 h-[300px]">No trending tokens in the snapshot yet.</Empty>;
  }
  return (
    <div className="flex flex-col gap-3">
      <PageHeader art={{ from: 'Pool & trades', to: 'Why this state' }} title="Token Autopsy" description="Trace a token’s lifecycle state to the trading signals and reserve of its main pool."
        jump={data ? { to: '#token-evidence', label: 'See the evidence' } : undefined}>
        <Button variant="outline" disabled={!data && !watching} aria-pressed={watching} onClick={() => setWatchError(!toggleWatch(mint))}><Star /> {watching ? 'Remove from Watchlist' : 'Add to Watchlist'}</Button>
        {data && <Button variant="outline" asChild>
          <Link to="#exit-capacity" onClick={(event) => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            const target = document.getElementById('exit-capacity');
            target?.focus({ preventScroll: true });
            target?.scrollIntoView({ block: 'start' });
          }}><Droplet /> Compare positions</Link>
        </Button>}
        <Button disabled={!data} onClick={() => setTokenShareMint(mint)}><Sparkles /> Create Token Share Card</Button>
        {snapshot && <Button variant="outline" asChild><Link to={`/autopsy/${mint}`}>Open latest observation</Link></Button>}
        {research.data?.report
          ? <Button variant="outline" onClick={() => setMarketShare(true)}>Market Share Card</Button>
          : <Button variant="outline" asChild><Link to="/research">Market Research</Link></Button>}
        <Button variant="outline" asChild><a href={`https://solscan.io/token/${mint}`} target="_blank" rel="noreferrer">Open on Solscan <ArrowUpRight /></a></Button>
        {data?.token.pool
          ? <Button variant="outline" asChild><a href={`https://www.geckoterminal.com/solana/pools/${data.token.pool}`} target="_blank" rel="noreferrer">Open on GeckoTerminal <ArrowUpRight /></a></Button>
          : <Button variant="outline" disabled>Open on GeckoTerminal <ArrowUpRight /></Button>}
      </PageHeader>
      {watchError && <p role="status">Could not update the Watchlist in this browser.</p>}
      {error && !data && !isFetching && <Empty className="h-[200px]"><div className="space-y-3"><p>{error instanceof TypeError ? 'The token API could not be reached.' : error.message}</p><Button variant="outline" onClick={() => void refetch()}>Retry Token Autopsy</Button></div></Empty>}
      {isLoading && <LoadingPanel key={mint} className="min-h-[400px]" title="Loading Token Autopsy…" detail="Reading pool trades, candles and holder data for the evidence and Exit Capacity." />}
      {data && (
        <>
          <TokenStrip data={data} />
          <LifecycleReadCard id="token-read" read={data.read} title={`The read on $${data.token.symbol.toUpperCase()}`}
            links={{ move: '#status-timeline', evidence: '#token-evidence', position: '#exit-capacity' }} />
          <WatchPanel data={data} />
          <WhyPanel key={mint} data={data} />
          <div className="grid gap-3 2xl:grid-cols-[minmax(0,0.92fr)_minmax(0,1fr)_minmax(0,1.08fr)]"><Timeline data={data} /><VolumeLiquidity data={data} /><Wallets data={data} /></div>
          <div className="grid gap-3 xl:grid-cols-2"><ExitGauge data={data} /><Repeating data={data} /></div>
          <Summary data={data} />
          <EvidenceLog data={data} />
          <Attribution asOf={data.meta.asOf} />
        </>
      )}
      <TokenShareDialog mint={mint} symbol={data?.token.symbol} snapshotId={data?.meta.snapshotId} open={tokenShareMint === mint} onOpenChange={(open) => setTokenShareMint(open ? mint : undefined)} />
      {research.data?.report && <ShareDialog open={marketShare} onOpenChange={setMarketShare} reportId={research.data.report.id} />}
    </div>
  );
}
