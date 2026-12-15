import { Link } from 'react-router';
import { ArrowDownRight, CalendarClock, Droplets, ShieldCheck, Users } from 'lucide-react';
import { CartesianGrid, ReferenceArea, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip as ChartTooltip, XAxis, YAxis, ZAxis, Cell } from 'recharts';
import { methodology, states } from '@shared/methodology';
import { walletMapSide, walletSides } from '@shared/participants';
import { solscanAccount } from '@shared/links';
import type { Autopsy, WhoGroup } from '@shared/types';
import { InfoTip, Marked, StateBadge, chartTooltipAppearance, stateColor } from '@/components/common';
import { Pill } from '@/components/answer';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { count, dateTime, pct, shortAddress, signedPct, time, usd } from '@/lib/format';
import { cn } from '@/lib/utils';
import { TokenFindingShare } from '@/screens/ShareDialog';
import { tokenShareTopics, type TokenShareTopic } from '@shared/share';

/** Wallet groups of the trade window: what each wallet did in it, never who it is. Interface names and colours only. */
export const whoGroups: Record<WhoGroup, { label: string; color: string }> = {
  entry: { label: 'Large entry held', color: 'var(--golden)' },
  buyOnly: { label: 'Bought only', color: 'var(--alive)' },
  twoWay: { label: 'Bought and sold', color: '#a78bfa' },
  sellOnly: { label: 'Sold only', color: 'var(--zombie)' },
};
const groupOrder: WhoGroup[] = ['entry', 'buyOnly', 'twoWay', 'sellOnly'];

/** Links at the foot of a card to the blocks below that prove it. They open the evidence section that holds them. */
function ProofLinks({ links }: { links: { label: string; anchor: string }[] }) {
  return (
    <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
      {links.map((item) => (
        <Link key={item.anchor} to={`#${item.anchor}`} className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11.5px] text-muted-foreground hover:border-primary/50 hover:text-foreground">
          {item.label}<ArrowDownRight className="size-3" />
        </Link>
      ))}
    </div>
  );
}

function CardShell({ icon: Icon, title, tip, children, id, share }: { icon: typeof Users; title: string; tip: string; children: React.ReactNode; id?: string; share?: React.ReactNode }) {
  return (
    <section id={id} aria-label={title} className="panel flex min-w-0 scroll-mt-16 flex-col gap-2.5 px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-muted-foreground"><Icon className="size-4 shrink-0 text-primary" />{title}<InfoTip>{tip}</InfoTip></p>
        {share}
      </div>
      {children}
    </section>
  );
}

function StripShare({ data, topic }: { data: Autopsy; topic: TokenShareTopic }) {
  return <TokenFindingShare compact label={`Share ${tokenShareTopics[topic].title}`} mint={data.token.mint} symbol={data.token.symbol}
    snapshotId={data.meta.snapshotId} move={data.pin?.move?.at} topic={topic} />;
}

/** A 100% bar of parts with their colours; parts below a hair are still drawn a hair wide. */
function Stacked({ parts, label, height = 'h-3' }: { parts: { key: string; value: number; color: string; title: string }[]; label: string; height?: string }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  return (
    <div role="img" aria-label={label} className={cn('flex w-full gap-px overflow-hidden rounded-full bg-muted', height)}>
      {total > 0 && parts.filter((part) => part.value > 0).map((part) => (
        <span key={part.key} title={part.title} style={{ width: `${Math.max(1.5, (part.value / total) * 100)}%`, background: part.color }} />
      ))}
    </div>
  );
}

/** 1 · Who trades it: the trade window's volume by wallet group, then CoinGecko's 24h wallet sides as Token Screener shows them. */
function WhoCard({ data }: { data: Autopsy }) {
  const { who } = data;
  const sides = walletSides(data.token.metrics);
  const window = who.window;
  return (
    <CardShell id="who-trades" icon={Users} title="Who trades it" share={who.points.length > 0 && <StripShare data={data} topic="wallets" />} tip={`The trade window's USD volume split by what each wallet did in it: a large entry still held (bought at least ${pct(methodology.golden.entryShare, 1)} of the reserve, sold at most ${pct(1 - methodology.golden.holdConviction, 0)} of it), bought only, bought and sold, or sold only. A group leads with ${pct(methodology.strip.leadShare, 0)} of the volume. The thin bar is CoinGecko's 24h wallet count by side, the Token Screener column. Observed trading: no role or intent is named.`}>
      <div className="flex flex-wrap items-center gap-2"><Pill tone={who.tone}>{who.verdict}</Pill>
        {window && <span className="text-[11.5px] text-muted-foreground num">{count(window.trades)} trades · {count(window.wallets)} wallets · {time(window.from)}–{time(window.to)} UTC{window.complete ? '' : ' · sample'}</span>}</div>
      {who.groups.length > 0 && <>
        <Stacked label={who.groups.map((group) => `${whoGroups[group.key].label} ${pct(group.share)}`).join(', ')}
          parts={who.groups.map((group) => ({ key: group.key, value: group.share, color: whoGroups[group.key].color, title: `${whoGroups[group.key].label}: ${pct(group.share)} of volume, ${count(group.wallets)} wallets` }))} />
        <ul className="grid gap-y-0.5 text-[11.5px]">
          {groupOrder.map((key) => {
            const group = who.groups.find((item) => item.key === key)!;
            return (
              <li key={key} className="flex min-w-0 items-center gap-1.5">
                <span className="size-2 shrink-0 rounded-full" style={{ background: whoGroups[key].color }} />
                <span className="text-muted-foreground">{whoGroups[key].label}</span>
                <strong className="ml-auto num">{pct(group.share, 0)}</strong><span className="w-[72px] text-right num text-muted-foreground">{count(group.wallets)} wallets</span>
              </li>
            );
          })}
        </ul>
      </>}
      {sides && (
        <div className="grid gap-1">
          <p className="flex justify-between text-[11px] text-muted-foreground"><span>24h wallets by side · CoinGecko</span><span className="num">{count(sides.wallets)} wallets</span></p>
          <Stacked height="h-1.5" label={`Bought only ${pct(sides.buyOnly)}, bought and sold ${pct(sides.both)}, sold only ${pct(sides.sellOnly)}`}
            parts={[
              { key: 'buy', value: sides.buyOnly, color: whoGroups.buyOnly.color, title: `Bought only ${pct(sides.buyOnly)}` },
              { key: 'both', value: sides.both, color: whoGroups.twoWay.color, title: `Bought and sold ${pct(sides.both)}` },
              { key: 'sell', value: sides.sellOnly, color: whoGroups.sellOnly.color, title: `Sold only ${pct(sides.sellOnly)}` },
            ]} />
        </div>
      )}
      {who.text.map((line) => <p key={line} className="text-[12.5px] leading-snug text-foreground/85"><Marked text={line} /></p>)}
      <ProofLinks links={[{ label: 'Wallet map', anchor: 'wallet-map' }, { label: 'Top traders', anchor: 'top-traders' }]} />
    </CardShell>
  );
}

/**
 * The main-pool reserve over the Liquidity Flow window as a waterfall: where it started, each hour's change, where it is
 * now. CoinGecko liquidity events in the window are marked above. Drawn from stored snapshot readings.
 */
function ReserveWaterfall({ data }: { data: Autopsy }) {
  const flow = data.liquidityFlow;
  const hours = methodology.liquidityFlow.hours;
  const points = data.story.points.filter((point) => point.reserve != null);
  const last = points.at(-1);
  if (!last || points.length < 2) return null;
  const end = last.t;
  const start = flow.from ? Date.parse(flow.from) : end - hours * 3600000;
  const at = (t: number) => [...points].reverse().find((point) => point.t <= t)?.reserve ?? points.find((point) => point.t >= t)?.reserve ?? null;
  const steps = Math.max(1, Math.round((end - start) / 3600000));
  const span = (end - start) / steps;
  const levels = Array.from({ length: steps + 1 }, (_, index) => at(start + index * span));
  if (levels.some((level) => level == null)) return null;
  const values = levels as number[];
  const lo = Math.min(...values) * 0.97;
  const hi = Math.max(...values) * 1.01;
  const W = 300; const H = 96; const top = 14; const bottom = 18; const left = 30; const right = 30;
  const y = (value: number) => top + (1 - (value - lo) / Math.max(1e-9, hi - lo)) * (H - top - bottom);
  const slot = (W - left - right) / steps;
  const events = data.liquiditySource === 'coingecko' ? data.liquidity.filter((event) => Date.parse(event.at) >= start && Date.parse(event.at) <= end) : [];
  const x = (t: number) => left + ((t - start) / Math.max(1, end - start)) * (W - left - right);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Reserve ${usd(values[0])} ${hours}h ago to ${usd(values.at(-1))} now, by hour`}>
      <line x1={left - 4} x2={left + slot * 0.2} y1={y(values[0])} y2={y(values[0])} stroke="currentColor" strokeOpacity={0.6} strokeWidth={2} />
      <text x={left - 6} y={y(values[0]) + 3} textAnchor="end" className="fill-muted-foreground text-[8px] num">{usd(values[0], 0)}</text>
      {values.slice(1).map((value, index) => {
        const before = values[index];
        const up = value >= before;
        const yTop = y(Math.max(value, before));
        const height = Math.max(1.5, Math.abs(y(value) - y(before)));
        return (
          <g key={index}>
            <rect x={left + slot * index + slot * 0.18} width={slot * 0.64} y={yTop} height={height} rx={1.5} fill={up ? 'var(--inflow)' : 'var(--outflow)'}>
              <title>{`${dateTime(start + index * span)} – ${time(start + (index + 1) * span)} UTC: ${usd(before)} → ${usd(value)} (${signedPct(before ? value / before - 1 : null)})`}</title>
            </rect>
            {index < steps - 1 && <line x1={left + slot * (index + 0.82)} x2={left + slot * (index + 1.18)} y1={y(value)} y2={y(value)} stroke="currentColor" strokeOpacity={0.35} strokeDasharray="2 2" />}
          </g>
        );
      })}
      <line x1={W - right - slot * 0.2} x2={W - right + 4} y1={y(values.at(-1)!)} y2={y(values.at(-1)!)} stroke="currentColor" strokeWidth={2} />
      <text x={W - right + 6} y={y(values.at(-1)!) + 3} className="fill-foreground text-[8px] font-semibold num">{usd(values.at(-1), 0)}</text>
      {events.map((event) => (
        <path key={`${event.at}${event.tx}`} d={event.kind === 'add' ? `M${x(Date.parse(event.at))} 3 l3.5 6 h-7 z` : `M${x(Date.parse(event.at))} 9 l3.5 -6 h-7 z`}
          fill={event.kind === 'add' ? 'var(--inflow)' : 'var(--outflow)'}><title>{`${dateTime(event.at)} UTC · LP ${event.kind === 'add' ? 'add' : 'remove'} ${usd(Math.abs(event.usd))}`}</title></path>
      ))}
      <text x={left} y={H - 4} className="fill-muted-foreground text-[8px]">{hours}h ago</text>
      <text x={W - right} y={H - 4} textAnchor="end" className="fill-muted-foreground text-[8px]">now</text>
    </svg>
  );
}

/** 2 · Is liquidity entering or leaving: the Liquidity answer, the reserve's path by hour and the price and depth parts. */
function LiquidityPulse({ data }: { data: Autopsy }) {
  const answer = data.answer.liquidity;
  const flow = data.liquidityFlow;
  const lp = data.liquiditySource === 'coingecko' ? data.liquidity : [];
  return (
    <CardShell id="liquidity-pulse" icon={Droplets} title={`Liquidity in or out (${methodology.liquidityFlow.hours}h)`} share={data.liquidityFlow.level !== 'Unknown' && <StripShare data={data} topic="liquidity" />} tip={`The main-pool reserve against its reading ${methodology.liquidityFlow.hours}h earlier (Liquidity Flow), hour by hour from stored snapshots. On a constant-product pool the change splits into a price part and a depth part: depth is liquidity added or removed. Triangles mark CoinGecko liquidity events. Where USD entered or left, not why; no state rule reads it.`}>
      <div className="flex flex-wrap items-center gap-2">
        {answer && <Pill tone={answer.tone}>{answer.verdict}</Pill>}
        <span className={cn('text-[20px] font-bold num', flow.change == null ? 'text-muted-foreground' : flow.change >= 0 ? 'text-inflow' : 'text-outflow')}>{signedPct(flow.change)}</span>
        {flow.reserveBefore != null && <span className="text-[11.5px] text-muted-foreground num">{usd(flow.reserveBefore)} → {usd(flow.reserveNow)}</span>}
      </div>
      <ReserveWaterfall data={data} />
      {(flow.price != null || flow.depth != null || lp.length > 0) && (
        <div className="flex flex-wrap gap-1.5 text-[11px] num">
          {flow.price != null && <span className="rounded border px-1.5 py-px">Price part <strong>{signedPct(flow.price)}</strong></span>}
          {flow.depth != null && <span className={cn('rounded border px-1.5 py-px', flow.lp === 'removed' ? 'border-outflow/50 text-outflow' : flow.lp === 'added' ? 'border-inflow/50 text-inflow' : '')}>Depth part <strong>{signedPct(flow.depth)}</strong></span>}
          {lp.length > 0 && <span className="rounded border px-1.5 py-px">LP events <strong>{count(lp.filter((event) => event.kind === 'add').length)}</strong> add · <strong>{count(lp.filter((event) => event.kind === 'remove').length)}</strong> remove</span>}
        </div>
      )}
      {answer?.text && <p className="text-[12.5px] leading-snug text-foreground/85"><Marked text={answer.text} /></p>}
      <ProofLinks links={[{ label: 'Liquidity Flow', anchor: 'liquidity-flow' }, { label: 'Exit Capacity', anchor: 'exit-capacity' }]} />
    </CardShell>
  );
}

/** 3 · A day later: where observed tokens in this state stood a day after their first reading in it. Counts, not odds. */
function OutcomeCard({ data }: { data: Autopsy }) {
  const { outcome, token } = data;
  const shown = outcome.n > 0;
  const quiet = token.state === 'Dormant' || token.state === 'Unknown'
    ? null : states.filter((state) => state !== token.state && (state === 'Dormant' || state === 'Unknown')).reduce((sum, state) => sum + outcome.to[state], 0);
  return (
    <CardShell id="state-outcome" icon={CalendarClock} title={`${outcome.hours}h after reading ${token.state}`} share={shown && <StripShare data={data} topic="outcome" />} tip={`Every observed token's first stored reading in ${token.state}, against its reading ${outcome.hours}h later (within ${methodology.strip.outcomeToleranceHours}h), over the stored history. One reading per token. Counts of what happened, not a probability or a forecast for this token; below ${methodology.confirmMin} tokens no count is shown.`}>
      {shown ? <>
        <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
          <p><span className="text-[22px] font-bold num" style={{ color: stateColor[token.state] }}>{count(outcome.to[token.state])}</span><span className="text-[13px] text-muted-foreground num"> of {count(outcome.n)}</span>
            <span className="block text-[11px] text-muted-foreground">still {token.state}</span></p>
          {quiet != null && <p><span className="text-[22px] font-bold num text-dormant">{count(quiet)}</span><span className="text-[13px] text-muted-foreground num"> of {count(outcome.n)}</span>
            <span className="block text-[11px] text-muted-foreground">Dormant or Unknown</span></p>}
        </div>
        <Stacked label={states.filter((state) => outcome.to[state]).map((state) => `${state} ${count(outcome.to[state])}`).join(', ')}
          parts={states.map((state) => ({ key: state, value: outcome.to[state], color: stateColor[state], title: `${state}: ${count(outcome.to[state])} of ${count(outcome.n)}` }))} />
        <ul className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] text-muted-foreground">
          {states.filter((state) => outcome.to[state]).map((state) => (
            <li key={state} className="flex items-center gap-1"><span className="size-2 rounded-full" style={{ background: stateColor[state] }} />{state} <span className="num text-foreground">{count(outcome.to[state])}</span></li>
          ))}
        </ul>
      </> : null}
      {outcome.self && <p className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">This token: <StateBadge state={outcome.self} /> {outcome.hours}h ago → <StateBadge state={token.state} /> now</p>}
      {outcome.text[0] && <p className="text-[12.5px] leading-snug text-foreground/85"><Marked text={outcome.text[0]} /></p>}
      <ProofLinks links={[{ label: 'Lifecycle story', anchor: 'status-timeline' }, { label: 'State Durability', anchor: 'state-durability' }]} />
    </CardShell>
  );
}

/** 4 · Does the state hold: the Hold answer, the last snapshots as one square each, and the reading that would change it. */
function HoldCard({ data }: { data: Autopsy }) {
  const { hold } = data.answer;
  const points = data.story.points.slice(-methodology.strip.snapshots);
  const same = points.filter((point) => point.state === data.token.state).length;
  return (
    <CardShell id="state-hold" icon={ShieldCheck} title="Does the state hold?" share={points.length > 1 && <StripShare data={data} topic="durability" />} tip={`State Durability and the rule nearest to a change. Each square is one of the last ${methodology.strip.snapshots} stored observations of this token, coloured by its state. Counts of snapshots and moves, not a probability.`}>
      <div className="flex flex-wrap items-center gap-2"><Pill tone={hold.tone}>{hold.verdict}</Pill>
        {points.length > 0 && <span className="text-[11.5px] text-muted-foreground num">{data.token.state} in {count(same)} of the last {count(points.length)} snapshots</span>}</div>
      {points.length > 0 && (
        <div className="flex gap-[3px]" role="img" aria-label={points.map((point) => `${dateTime(point.t)} ${point.state}`).join(', ')}>
          {points.map((point) => (
            <span key={point.t} title={`${dateTime(point.t)} UTC · ${point.state}`} className="h-5 min-w-0 flex-1 rounded-[3px]" style={{ background: stateColor[point.state], opacity: point.state === data.token.state ? 1 : 0.55 }} />
          ))}
        </div>
      )}
      {points.length > 0 && <p className="flex justify-between text-[10.5px] text-muted-foreground num"><span>{dateTime(points[0].t)}</span><span>{dateTime(points.at(-1)!.t)} UTC</span></p>}
      {hold.text && <p className="text-[12.5px] leading-snug text-foreground/85"><Marked text={hold.text} /></p>}
      {hold.change && <p className="rounded-md border border-dashed px-2 py-1 text-[12px] leading-snug"><Marked text={hold.change} /></p>}
      {hold.often.map((line) => <p key={line} className="text-[11.5px] text-muted-foreground"><Marked text={line} /></p>)}
      <ProofLinks links={hold.proof} />
    </CardShell>
  );
}

/**
 * Decision strip at the top of Token Autopsy, docs/METHODOLOGY.md#decision-strip: four answers of the same shape for every
 * token. Who trades it, is liquidity entering or leaving, what came of this state a day on, and does it hold. Verdicts and
 * sentences come from the API; React draws their figures.
 */
export function DecisionStrip({ data }: { data: Autopsy }) {
  return (
    <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
      <WhoCard data={data} />
      <LiquidityPulse data={data} />
      <OutcomeCard data={data} />
      <HoldCard data={data} />
    </div>
  );
}

/**
 * Wallet map: each of the window's busiest wallets by its net side (sold only ← bought and sold → bought only) and its
 * window volume against the pool reserve. A swarm in the middle is wallets trading both ways; large points to the right
 * bought and kept. Observed trading; the map names no role.
 */
export function WalletMap({ data }: { data: Autopsy }) {
  const { who } = data;
  const reserve = who.reserveUsd;
  const rows = who.points.map((point) => {
    const volume = point.boughtUsd + point.soldUsd;
    const net = volume > 0 ? (point.boughtUsd - point.soldUsd) / volume : 0;
    return { ...point, volume, net, x: walletMapSide(net, point.wallet), y: reserve ? volume / reserve : volume };
  });
  const yLabel = reserve ? (value: number) => pct(value, value < 0.01 ? 2 : 1) : (value: number) => usd(value, 0);
  return (
    <Card id="wallet-map" className="h-full scroll-mt-16">
      <CardHeader className="flex-col items-start gap-0">
        <div className="flex w-full items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2"><Users className="size-4 text-primary" /> Wallet map
          <InfoTip>{`The ${methodology.strip.mapWallets} busiest wallets of the trade window. Across: net side, (bought − sold) ÷ the wallet's window volume, from sold only on the left to bought only on the right; the shaded band is about even, within ${pct(methodology.traders.evenShare, 0)}; wallets at either edge are spread slightly so they stay visible. Up: the wallet's window volume ${reserve ? 'as a share of the pool reserve' : 'in USD'}, log scale. Point size: window volume. Colour: the wallet's group. Observed trading in one window; a wallet address is a route, not a person.`}</InfoTip></CardTitle>
        {rows.length >= 2 && <StripShare data={data} topic="wallets" />}
        </div>
        <CardDescription>{who.window ? `${count(rows.length)} of ${count(who.window.wallets)} wallets · ${usd(who.window.volumeUsd)} in ${count(who.window.trades)} trades · ${dateTime(who.window.from)} – ${time(who.window.to)} UTC` : 'No trade window was read for the main pool.'}</CardDescription>
      </CardHeader>
      <CardContent className="mt-1">
        {rows.length < 2 ? <p className="py-10 text-center text-[13px] text-muted-foreground">Too few wallets to map.</p> : <>
          <ResponsiveContainer width="100%" height={290}>
            <ScatterChart margin={{ top: 8, right: 8, bottom: 4, left: 0 }}>
              <CartesianGrid stroke="#ffffff10" />
              <ReferenceArea x1={-methodology.traders.evenShare} x2={methodology.traders.evenShare} fill="#a78bfa" fillOpacity={0.12} />
              <ReferenceLine x={0} stroke="#ffffff40" strokeDasharray="3 3" />
              <XAxis type="number" dataKey="x" domain={[-1.1, 1.1]} ticks={[-1, -0.5, 0, 0.5, 1]} tick={{ fill: '#93a89d', fontSize: 10.5 }} axisLine={false} tickLine={false}
                tickFormatter={(value: number) => (value === -1 ? 'Sold only' : value === 1 ? 'Bought only' : value === 0 ? 'Even' : '')} />
              <YAxis type="number" dataKey="y" scale="log" domain={['auto', 'auto']} tick={{ fill: '#93a89d', fontSize: 10.5 }} axisLine={false} tickLine={false} width={46} tickFormatter={yLabel} />
              <ZAxis type="number" dataKey="volume" range={[18, 420]} />
              <ChartTooltip {...chartTooltipAppearance} cursor={{ strokeDasharray: '3 3' }}
                content={({ payload }) => {
                  const row = payload?.[0]?.payload as (typeof rows)[number] | undefined;
                  if (!row) return null;
                  return (
                    <div style={chartTooltipAppearance.contentStyle} className="px-2.5 py-1.5">
                      <p className="font-mono text-[12px] font-semibold">{shortAddress(row.wallet)}</p>
                      <p style={{ color: whoGroups[row.group].color }}>{whoGroups[row.group].label}</p>
                      <p className="num">Bought {usd(row.boughtUsd)} · Sold {usd(row.soldUsd)}</p>
                      <p className="num">{count(row.trades)} trades{reserve ? ` · ${pct(row.volume / reserve, 2)} of reserve` : ''}</p>
                    </div>
                  );
                }} />
              <Scatter data={rows} isAnimationActive={false} onClick={(point) => { const wallet = (point as unknown as { wallet?: string }).wallet; const href = wallet ? solscanAccount(wallet) : null; if (href) window.open(href, '_blank', 'noopener'); }} className="cursor-pointer">
                {rows.map((row) => <Cell key={row.wallet} fill={whoGroups[row.group].color} fillOpacity={0.7} stroke={whoGroups[row.group].color} />)}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
          <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px]">
            {groupOrder.map((key) => (
              <li key={key} className="flex items-center gap-1.5 text-muted-foreground"><span className="size-2.5 rounded-full" style={{ background: whoGroups[key].color }} />{whoGroups[key].label}
                <span className="num text-foreground">{count(rows.filter((row) => row.group === key).length)}</span></li>
            ))}
            <li className="ml-auto text-muted-foreground">Click a point to open the wallet on Solscan</li>
          </ul>
        </>}
      </CardContent>
    </Card>
  );
}
