import { useChartWidth } from '@/lib/chart-width';
import { LaunchpadMark, SegmentGlyph } from '@/components/launchpad';
import { LoadingPanel } from '@/components/loading';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Activity, CalendarDays, Clock, ExternalLink, FileText, Grid2x2, Info, Layers, Rocket, Share2, Sparkles, Target, TrendingUp, Boxes } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import { methodology } from '@shared/methodology';
import type { State, SurvivalStudy } from '@shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { screenQuestion, Attribution, Emphasis, Empty, Finding, InfoTip, PageHeader, stateColor, Marked } from '@/components/common';
import { survivalQuery, useSurvival, useTokenIndex } from '@/lib/api';
import { count, pct } from '@/lib/format';
import { DateChip } from './MarketPulse';
import { ShareDialog } from './ShareDialog';
import { MarkerSurvival } from '@/components/markers';
import { PoolFlowPanel } from '@/components/liquidity';
import { usePoolFlows } from '@/lib/api';
import { DayLaterPanel, RegimeText } from '@/components/reads';

const curveColors: Record<string, string> = { all: '#27e38a', ai: '#9b7bf0', meme: '#e8d13a' };

function Insight({ data, onShare }: { data: SurvivalStudy; onShare: () => void }) {
  const { headline, highlight, body } = data.narrative;
  return (
    <section id="study-insight" className="panel-glow grid scroll-mt-16 items-center gap-5 px-4 py-5 sm:px-6 2xl:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-[14px] font-semibold text-primary"><Sparkles className="size-4" /> Study Insight · all ages</p>
        <h2 className="mt-1.5 text-[28px] leading-[1.15] font-bold tracking-tight"><Emphasis text={headline} highlight={highlight} /></h2>
        <p className="mt-2 max-w-[760px] text-[14.5px] leading-snug text-foreground/85"><Marked text={body} /></p>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4 self-stretch border-t pt-4 2xl:flex-nowrap 2xl:border-t-0 2xl:border-l 2xl:pt-0 2xl:pl-6">
        <div className="max-w-[330px]">
          <p className="flex items-center gap-2 text-[14px] font-semibold"><Info className="size-4" /> Key Takeaways</p>
          <div className="mt-2.5 flex flex-col gap-2">{data.takeaways.map(({ text, kind }, index) => <Finding key={index} kind={kind} size="sm" delay={index * 90}>{text}</Finding>)}</div>
        </div>
        <div className="flex flex-col items-center gap-2.5">
          <Button size="lg" onClick={onShare}>Share Study <Share2 /></Button>
          <Link to="/research" className="flex items-center gap-1 text-[12.5px] underline underline-offset-2 hover:text-primary">View full report <ExternalLink className="size-3.5" /></Link>
        </div>
      </div>
    </section>
  );
}

function Filters({ value, onApply, options }: { value: Record<string, string>; onApply: (next: Record<string, string>) => void; options: { launchpads: string[]; dexes: string[]; sectors: string[] } }) {
  const [draft, setDraft] = useState(value);
  const fields: [string, string, typeof Rocket, [string, string][]][] = [
    ['launchpad', 'Launchpad', Rocket, [['all', 'All Launchpads'], ...options.launchpads.map((name) => [name, name] as [string, string])]],
    ['dex', 'DEX', Layers, [['all', 'All DEXs'], ...options.dexes.map((name) => [name, name] as [string, string])]],
    ['sector', 'Sector', Grid2x2, [['all', 'All Sectors'], ...options.sectors.map((name) => [name, name] as [string, string])]],
    ['days', 'Cohort Date', CalendarDays, [['90', 'Last 90 Days'], ['30', 'Last 30 Days'], ['7', 'Last 7 Days'], ['1', 'Last 24 Hours']]],
    ['age', 'Age Bucket', Clock, [['all', 'All Ages'], ['d0', 'D0'], ['d1', 'D1–D6'], ['d7', 'D7–D29'], ['d30', 'D30–D89'], ['d90', 'D90+']]],
  ];
  return (
    <section id="survival-filters" className="panel grid items-center gap-3 px-4 py-3 min-[640px]:grid-cols-2 min-[768px]:grid-cols-3 min-[1024px]:grid-cols-6 min-[1400px]:grid-cols-[minmax(190px,auto)_repeat(5,minmax(0,1fr))_auto]">
      <div className="col-span-full flex items-center gap-3 min-[1400px]:col-span-1">
        <Target className="size-8 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[16px] font-semibold whitespace-nowrap">Cohort Exploration <InfoTip>Filters apply to the launch cohort: tokens Token Pulse first saw in new pools (and Megafilter launch samples with an Analyst key).</InfoTip></p>
          <p className="text-[12px] text-muted-foreground">Build and compare launch cohorts.</p>
        </div>
      </div>
      {fields.map(([key, label, Icon, items]) => (
        <div key={key} className="flex h-[48px] min-w-0 items-center gap-2 rounded-lg border bg-background/50 pr-1.5 pl-2.5 transition-colors focus-within:border-primary/50 hover:border-primary/30">
          <Icon className="hidden size-4 shrink-0 text-foreground/70 2xl:block" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] leading-none text-muted-foreground">{label}</p>
            <Select value={draft[key] ?? items[0][0]} onValueChange={(next) => setDraft({ ...draft, [key]: next })}>
              <SelectTrigger className="mt-0.5 h-5 w-full min-w-0 border-none bg-transparent px-0 py-0 text-[13px] shadow-none *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate"><SelectValue /></SelectTrigger>
              <SelectContent>{items.map(([itemValue, itemLabel]) => <SelectItem key={itemValue} value={itemValue}>{itemLabel}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
      ))}
      <Button className="h-[48px] px-7 text-[14px]" onClick={() => onApply(draft)}>Apply</Button>
    </section>
  );
}

function Curve({ data }: { data: SurvivalStudy }) {
  const rows = data.curves[0]?.points.map((point, index) => ({ day: point.day, ...Object.fromEntries(data.curves.map((curve) => [curve.key, curve.points[index].share == null ? null : curve.points[index].share! * 100])) })) ?? [];
  const lastIndex = Object.fromEntries(data.curves.map((curve) => [curve.key, curve.points.reduce((last, point, index) => (point.share == null ? last : index), -1)]));
  const any = Object.values(lastIndex).some((index) => index >= 0);
  const pending = rows.filter((row) => data.curves.every((curve) => (row as Record<string, unknown>)[curve.key] == null)).map((row) => row.day);
  return (
    <Card id="survival-curve" className="h-full">
      <CardHeader className="flex-col items-stretch gap-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <CardTitle><Activity className="size-5 text-primary" /> Survival Curve (Retention) <InfoTip>Share of launch-cohort tokens of at least that age that still trade organically (Golden, Alive, Reviving or Declining). A point needs {methodology.curveMin}+ tokens of that age.</InfoTip></CardTitle>
          <span className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-foreground/85">{data.curves.map((curve) => <span key={curve.key} className="flex items-center gap-1.5 whitespace-nowrap"><span className="size-2 rounded-full" style={{ background: curveColors[curve.key] }} />{curve.label} <span className="text-muted-foreground num">(n={count(curve.n)})</span></span>)}</span>
        </div>
        <CardDescription>Share of launch cohort that remains alive (active) over time.</CardDescription>
      </CardHeader>
      <CardContent className="mt-3 flex flex-1 flex-col">
        {!any ? <Empty className="h-[200px]">Collecting the cohort. Points appear once {methodology.curveMin}+ tokens reach each age.</Empty> : (
          <>
            <ResponsiveContainer width="100%" height={196}>
              <LineChart data={rows} margin={{ top: 10, right: 52, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#173326" strokeDasharray="0" vertical={false} />
                <XAxis dataKey="day" tick={{ fill: '#cfdcd5', fontSize: 12 }} axisLine={{ stroke: '#1d3b2d' }} tickLine={false} padding={{ left: 14, right: 14 }} tickMargin={8} />
                <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} tick={{ fill: '#93a89d', fontSize: 11 }} axisLine={false} tickLine={false} width={42} />
                <ChartTooltip cursor={{ stroke: '#27e38a', strokeOpacity: 0.3 }} contentStyle={{ background: '#0a1912', border: '1px solid #173326', borderRadius: 8, fontSize: 12 }} formatter={(value, name) => [value == null ? 'n/a' : `${(value as number).toFixed(1)}%`, data.curves.find((curve) => curve.key === name)?.label]} />
                {data.curves.map((curve) => <Line isAnimationActive={false} key={curve.key} dataKey={curve.key} stroke={curveColors[curve.key]} strokeWidth={2.4} connectNulls dot={{ r: 4, fill: '#06120c', stroke: curveColors[curve.key], strokeWidth: 2 }}
                  label={(props: { x?: number | string; y?: number | string; value?: unknown; index?: number }) => props.index === lastIndex[curve.key] && typeof props.value === 'number'
                    ? <g><rect x={Number(props.x) + 9} y={Number(props.y) - 10} width={46} height={20} rx={5} fill="#0b1f15" stroke={curveColors[curve.key]} strokeOpacity={0.6} /><text x={Number(props.x) + 32} y={Number(props.y) + 4} textAnchor="middle" fill="#eef5f1" fontSize={11.5} fontWeight={600}>{props.value.toFixed(1)}%</text></g>
                    : <g />} />)}
              </LineChart>
            </ResponsiveContainer>
            {pending.length > 0 && <p className="mt-2 text-[11.5px] text-muted-foreground">{pending.join(', ')}: pending — the cohort has not reached these ages yet.</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** The study's question and one answer: launches at least one age old that still read active, k of n. */
function ActiveAtAge({ data, age, onAge }: { data: SurvivalStudy; age: number; onAge: (days: number) => void }) {
  const cell = data.ages.find((entry) => entry.days === age) ?? data.ages[0];
  return (
    <section id="active-at-age" className="panel-glow grid scroll-mt-16 gap-4 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <p className="text-[12px] font-semibold tracking-[.08em] text-primary uppercase">The question</p>
        <h2 className="mt-1 text-[22px] leading-tight font-bold">What share of observed launches is still active at a chosen age?</h2>
        <p className="mt-1.5 text-[12.5px] text-muted-foreground">Active: the latest snapshot reads Golden, Alive, Reviving or Declining, the same Active rate as Market Pulse. Each age counts only launches at least that old, so every share has its own denominator.</p>
        <div className="mt-3 flex gap-1.5" role="group" aria-label="Age">
          {data.ages.map((entry) => (
            <Button key={entry.days} size="sm" variant={entry.days === cell?.days ? 'default' : 'outline'} aria-pressed={entry.days === cell?.days} onClick={() => onAge(entry.days)}>{entry.days}d or older</Button>
          ))}
        </div>
      </div>
      {cell && (
        <div className="flex flex-col justify-center rounded-xl border bg-background/50 px-4 py-3">
          {cell.enough ? (
            <>
              <p className="text-[40px] leading-none font-bold num text-primary">{pct(cell.n ? cell.active / cell.n : null)}</p>
              <p className="mt-1 text-[14px]"><b className="num">{count(cell.active)}</b> of <b className="num">{count(cell.n)}</b> launches at least {cell.days} days old read active</p>
            </>
          ) : (
            <>
              <p className="text-[20px] font-semibold">Not enough launches yet</p>
              <p className="mt-1 text-[13px] text-muted-foreground"><span className="num">{count(cell.n)}</span> launches are at least {cell.days} days old; a share needs {methodology.cohortAges.min}.</p>
            </>
          )}
          <p className="mt-2 text-[11.5px] text-muted-foreground">Coverage: {data.ages.map((entry) => `${entry.days}d ${count(entry.n)}`).join(' · ')} launches, of {count(data.insight.launches)} in the cohort.</p>
        </div>
      )}
    </section>
  );
}

/**
 * The Screener path to the same launches: snapshot, classified launch cohort, launchpad, the age threshold and the
 * study's own filters (cohort date window as a maximum age, sector, DEX).
 */
function cohortPath(data: SurvivalStudy, launchpad: string, age: number, filters: Record<string, string>) {
  const params = new URLSearchParams({ launchpad, minAge: String(age), cohort: 'launch' });
  if (data.meta.snapshotId != null) params.set('snapshot', String(data.meta.snapshotId));
  if (Number(filters.days) > 0) params.set('maxAge', String(Number(filters.days) * 24));
  if (filters.sector && filters.sector !== 'all') params.set('sector', filters.sector);
  if (filters.dex && filters.dex !== 'all') params.set('dex', filters.dex);
  return `/screener?${params}`;
}

function LaunchpadComparison({ data, age, filters, onShare }: { data: SurvivalStudy; age: number; filters: Record<string, string>; onShare?: () => void }) {
  return (
    <Card id="launchpads" className="h-full scroll-mt-16">
      <CardHeader className="flex-col items-stretch gap-1"><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle><Layers className="size-5 text-primary" /> Launchpad Comparison <InfoTip>Launchpad from the mint suffix (pump, bonk, BAGS…) or the bonding-curve DEX. Each row counts the launches of that launchpad that are at least {age} days old in the latest snapshot and how many read Active (Golden, Alive, Reviving or Declining). It is the state now of launches past that age, not a reading taken at day {age}.</InfoTip></CardTitle>{onShare && <Button size="sm" variant="outline" onClick={onShare}><Share2 /> Share {age}d+ comparison</Button>}</div><CardDescription>Activity among observed launches aged {age}+ days: Active (Golden, Alive, Reviving or Declining) in the latest snapshot.</CardDescription></CardHeader>
      <CardContent className="mt-2">
        {data.launchpadAges.length > 0 && (
          <ul className="mb-3 grid gap-1.5 text-[12.5px]">
            {data.launchpadAges.map((row) => {
              const cell = row.ages.find((entry) => entry.days === age);
              return (
                <li key={row.name} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3.5rem_6.5rem_auto] items-center gap-2.5 rounded-lg border bg-background/40 px-2 py-1.5">
                  <LaunchpadMark name={row.name} />
                  <span className="flex h-2.5 overflow-hidden rounded-full bg-muted">{cell?.enough && <span className="bg-alive" style={{ width: `${(cell.active / cell.n) * 100}%` }} />}</span>
                  <span className="text-right font-semibold num">{cell?.enough ? pct(cell.active / cell.n) : '—'}</span>
                  <span className="text-right text-muted-foreground num">{cell?.enough ? <><b className="text-foreground">{count(cell.active)}</b> of {count(cell.n)}</> : `n=${count(cell?.n ?? 0)}, too few`}</span>
                  <Link to={cohortPath(data, row.name, age, filters)} className="text-[11.5px] font-semibold whitespace-nowrap text-primary hover:underline">View cohort →</Link>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mb-2 text-[11px] text-muted-foreground">Age threshold {age}+ days · a share needs {methodology.cohortAges.min} launches · View cohort opens the same launches in Token Screener at this snapshot.</p>
        <details className="group">
          <summary className="mb-1 cursor-pointer list-none text-[11px] font-semibold tracking-[.06em] text-muted-foreground uppercase hover:text-foreground">State mix, all ages <span className="font-normal tracking-normal normal-case">· every launch of the launchpad, a different denominator</span></summary>
        {data.launchpads.length === 0 ? <Empty className="h-[170px]">No launch cohort yet.</Empty> : (
          <Table className="min-w-[410px]">
            <TableHeader><TableRow><TableHead>Launchpad</TableHead><TableHead className="text-right">Active rate</TableHead>
              <TableHead className="pl-4"><span className="flex justify-end gap-4"><span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-alive" />Active</span><span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-zombie" />Zombie</span><span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-dormant" />Dormant</span></span></TableHead></TableRow></TableHeader>
            <TableBody>
              {data.launchpads.slice(0, 5).map((row) => {
                const parts = [[row.aliveRate, '#239760', 'Active'], [row.zombieRate, '#a64253', 'Zombie'], [row.dormantRate, '#6c4fc0', 'Dormant']] as const;
                return (
                  <TableRow key={row.name}>
                    <TableCell className="h-10 font-medium"><span className="flex items-center gap-2"><SegmentGlyph kind="launchpad" name={row.name} className="size-5" />{row.name}<span className="text-[11px] font-normal text-muted-foreground num">n={row.tokens}</span></span></TableCell>
                    <TableCell className="text-right font-semibold text-alive num">{pct(row.aliveRate)}</TableCell>
                    <TableCell className="w-[56%] pl-4">
                      <span className="flex h-6 overflow-hidden rounded-md bg-muted text-[11px] font-semibold">
                        {parts.map(([value, color, label]) => (value ?? 0) > 0 && (
                          <span key={label} title={`${label} ${pct(value)}`} className="grid min-w-0 place-items-center overflow-hidden text-white num" style={{ width: `${(value ?? 0) * 100}%`, background: color }}>
                            {(value ?? 0) >= 0.2 ? pct(value) : ''}
                          </span>
                        ))}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        </details>
      </CardContent>
    </Card>
  );
}

type FlowBox = { name: string; count: number; x: number; y: number; w: number; h: number };

function Flow({ data }: { data: SurvivalStudy }) {
  const { launchpads, dexes, states, links, total } = data.flow;
  const [box, measured] = useChartWidth<HTMLDivElement>(640);
  const title = <CardTitle><Activity className="size-5 text-primary" /> Cohort Flow: Launchpad → DEX → Lifecycle State <InfoTip>Launchpad of each cohort token, the DEX of its main pool now and its current state. Alive includes Reviving and Declining.</InfoTip></CardTitle>;
  if (!total) return <Card id="cohort-flow" className="h-full"><CardHeader>{title}</CardHeader><CardContent><Empty className="h-[220px]">No launch cohort yet.</Empty></CardContent></Card>;
  const W = measured;
  const top = 26;
  const gap = 7;
  const minH = 42;
  const span = 196;
  const nodeW = Math.min(180, Math.round(W * 0.23));
  const columns = [
    { x: 0, label: `Launchpad (${count(total)})`, nodes: launchpads.map((n) => ({ name: n.name, count: n.count })) },
    { x: (W - nodeW) / 2, label: `DEX (${count(total)})`, nodes: dexes.map((n) => ({ name: n.name, count: n.count })) },
    { x: W - nodeW, label: 'Current Lifecycle', nodes: states.map((n) => ({ name: n.state as string, count: n.count })) },
  ];
  const layout: FlowBox[][] = columns.map((column) => {
    let y = top;
    return column.nodes.map((node) => {
      const h = Math.max(minH, (node.count / total) * span);
      const box = { ...node, x: column.x, y, w: nodeW, h };
      y += h + gap;
      return box;
    });
  });
  const H = Math.max(...layout.map((column) => (column.length ? column[column.length - 1].y + column[column.length - 1].h : top))) + 2;
  const indexOf = (layer: number, name: string) => layout[layer].findIndex((node) => node.name === name);
  const valid = links.filter((link) => indexOf(link.layer, link.from) >= 0 && indexOf(link.layer + 1, link.to) >= 0);
  const outOffset = new Map<string, number>();
  const inOffset = new Map<string, number>();
  const sourceOrder = [...valid].sort((a, b) => a.layer - b.layer || indexOf(a.layer, a.from) - indexOf(b.layer, b.from) || indexOf(a.layer + 1, a.to) - indexOf(b.layer + 1, b.to));
  const sourceY = new Map<(typeof valid)[number], [number, number]>();
  for (const link of sourceOrder) {
    const from = layout[link.layer][indexOf(link.layer, link.from)];
    const key = `${link.layer}:${from.name}`;
    const t = (link.count / from.count) * from.h;
    const y = from.y + (outOffset.get(key) ?? 0);
    outOffset.set(key, (outOffset.get(key) ?? 0) + t);
    sourceY.set(link, [y, t]);
  }
  const targetOrder = [...valid].sort((a, b) => a.layer - b.layer || indexOf(a.layer, a.from) - indexOf(b.layer, b.from));
  const ribbons = targetOrder.map((link) => {
    const from = layout[link.layer][indexOf(link.layer, link.from)];
    const to = layout[link.layer + 1][indexOf(link.layer + 1, link.to)];
    const key = `${link.layer}:${to.name}`;
    const t2 = (link.count / to.count) * to.h;
    const y2 = to.y + (inOffset.get(key) ?? 0);
    inOffset.set(key, (inOffset.get(key) ?? 0) + t2);
    const [y1, t1] = sourceY.get(link)!;
    const x1 = from.x + from.w;
    const x2 = to.x;
    const mid = (x1 + x2) / 2;
    const color = link.layer === 1 ? stateColor[link.to as State] ?? '#27e38a' : '#27e38a';
    return <path key={`${link.layer}:${link.from}:${link.to}`} d={`M${x1} ${y1} C${mid} ${y1},${mid} ${y2},${x2} ${y2} L${x2} ${y2 + t2} C${mid} ${y2 + t2},${mid} ${y1 + t1},${x1} ${y1 + t1}Z`} fill={color} opacity={link.layer === 1 ? 0.3 : 0.17} />;
  });
  return (
    <Card id="cohort-flow" className="h-full">
      <CardHeader className="flex-col items-start gap-0">{title}<CardDescription>Token cohort flow from launchpads to DEXs and current lifecycle states.</CardDescription></CardHeader>
      <CardContent className="mt-3">
        <div ref={box} className="w-full min-w-0">
        {W < 520 ? (
          <div className="grid gap-3">
            {(['Launchpad → DEX', 'DEX → Lifecycle state'] as const).map((label, layer) => (
              <details key={label} className="rounded-md border px-3">
                <summary className="cursor-pointer py-2 text-sm font-semibold">{label}</summary>
                <ul className="grid gap-2 border-t py-3 text-xs">
                  {links.filter((link) => link.layer === layer).map((link) => (
                    <li key={`${link.from}:${link.to}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                      <span>{link.from} → {link.to}</span><span className="num">{count(link.count)} ({pct(link.count / total)})</span>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        ) : (
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-none" role="img" aria-label="Cohort flow from launchpad to DEX to lifecycle state">
          {columns.map((column) => <text key={column.label} x={column.x + nodeW / 2} y={12} textAnchor="middle" fill="#cfdcd5" fontSize={12.5} fontWeight={600}>{column.label}</text>)}
          {ribbons}
          {layout.flatMap((column, index) => column.map((node) => {
            const color = index === 2 ? stateColor[node.name as State] ?? '#27e38a' : '#27e38a';
            const cy = node.y + node.h / 2;
            return (
              <g key={`${index}:${node.name}`}>
                <rect x={node.x + 0.5} y={node.y + 0.5} width={node.w - 1} height={node.h - 1} rx={6} fill={color} fillOpacity={index === 2 ? 0.14 : 0.07} stroke={color} strokeOpacity={index === 2 ? 0.75 : 0.4} />
                <title>{node.name}: {count(node.count)} ({pct(node.count / total)})</title>
                <foreignObject x={node.x + 9} y={cy - 16} width={node.w - 18} height={32}>
                  <div className="truncate text-[12px] leading-4 font-semibold">{node.name}</div>
                  <div className="truncate text-[11px] leading-4 text-muted-foreground num">{count(node.count)} ({pct(node.count / total)})</div>
                </foreignObject>
              </g>
            );
          }))}
        </svg>
        )}
        </div>
      </CardContent>
    </Card>
  );
}

function Breakdown({ data }: { data: SurvivalStudy }) {
  return (
    <Card id="cohort-breakdown" className="h-full">
      <CardHeader className="flex-col items-start gap-0"><CardTitle><Grid2x2 className="size-5 text-primary" /> Breakdown: Launchpad × Sector <InfoTip>Sector from GeckoTerminal token categories. Memecoin launchpad tokens without a sector category count as Meme.</InfoTip></CardTitle><CardDescription>Survival outcomes by launchpad and sector (launch cohort).</CardDescription></CardHeader>
      <CardContent className="mt-1">
        {data.breakdown.length === 0 ? <Empty className="h-[200px]">No launch cohort yet.</Empty> : (
          <Table>
            <TableHeader><TableRow><TableHead>Launchpad</TableHead><TableHead>Sector</TableHead><TableHead className="text-right">Launches</TableHead><TableHead className="text-right">Alive-Rate</TableHead><TableHead className="text-right">Zombie-Rate</TableHead><TableHead className="text-right">Dormancy</TableHead></TableRow></TableHeader>
            <TableBody>
              {data.breakdown.map((row) => (
                <TableRow key={row.name}>
                  <TableCell><span className="flex items-center gap-2"><Rocket className="size-4 text-primary" />{row.launchpad}</span></TableCell>
                  <TableCell>{row.sector}</TableCell>
                  <TableCell className="text-right num">{count(row.tokens)}</TableCell>
                  <TableCell className="text-right font-semibold text-alive num">{pct(row.aliveRate)}</TableCell>
                  <TableCell className="text-right num">{pct(row.zombieRate)}</TableCell>
                  <TableCell className="text-right num">{pct(row.dormantRate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function Week({ data }: { data: SurvivalStudy }) {
  return (
    <Card className="h-full">
      <CardHeader className="items-center"><CardTitle><FileText className="size-5 text-primary" /> What changed this week</CardTitle><span className="rounded-md border px-2 py-0.5 text-[12px] text-foreground/85">Vs. prior 7 days</span></CardHeader>
      <CardContent className="mt-3 grid flex-1 items-center gap-5 md:grid-cols-[minmax(0,1fr)_200px]">
        <div className="flex gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-xl border border-primary/40 bg-primary/10"><TrendingUp className="size-7 text-primary" /></span>
          <Finding kind="change" label="This week" className="flex-1"><b><Marked text={data.week.headline} /></b> <span className="text-foreground/80"><Marked text={data.week.text} /></span></Finding>
        </div>
        <div className="flex flex-col gap-2.5 self-stretch border-white/10 md:border-l md:pl-5">
          {data.week.rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-3">
              <span className="min-w-0"><span className="block text-[12px] whitespace-nowrap text-foreground/80">{row.label}</span><span className="text-[17px] font-semibold num">{pct(row.value)}</span></span>
              <span className={row.deltaPp == null ? 'rounded-md border px-2 py-0.5 text-[11.5px] text-muted-foreground' : row.deltaPp >= 0 ? 'rounded-md bg-alive/12 px-2 py-0.5 text-[12px] text-alive num' : 'rounded-md bg-zombie/14 px-2 py-0.5 text-[12px] text-zombie num'}>{row.deltaPp == null ? 'baseline' : `${row.deltaPp >= 0 ? '▲ +' : '▼ '}${row.deltaPp.toFixed(1)} pp`}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function Methodology({ data }: { data: SurvivalStudy }) {
  const items = data.limits;
  return (
    <Card id="survival-methodology" className="h-full">
      <CardHeader><CardTitle><Boxes className="size-5 text-primary" /> Methodology &amp; Limits <InfoTip>Thresholds are heuristics until calibrated on validation/labels.csv.</InfoTip></CardTitle></CardHeader>
      <CardContent className="mt-3 flex flex-col gap-2">{items.map((text, index) => <Finding key={index} kind="caveat" size="sm" label="Limit" delay={index * 60}>{text}</Finding>)}</CardContent>
    </Card>
  );
}

export function Survival() {
  const [params, setParams] = useSearchParams();
  const { minAge, ...selection } = Object.fromEntries(params);
  const filters = { days: '90', ...selection };
  const changeAge = (days: number) => setParams(survivalQuery({ ...filters, minAge: String(days) }), { preventScrollReset: true });
  const setFilters = (next: Record<string, string>) => setParams(survivalQuery({ ...next, minAge }));
  const [share, setShare] = useState<{ query: string; age?: number }>();
  const pools = usePoolFlows(selection.snapshot);
  const age = methodology.cohortAges.days.find((days) => String(days) === minAge) ?? methodology.cohortAges.days[1] ?? methodology.cohortAges.days[0];
  const { data, error, isLoading } = useSurvival(filters);
  const tokens = useTokenIndex();
  const snapshot = data?.meta.snapshotId;
  const openShare = (minimumAge?: number) => {
    if (snapshot == null) return;
    setShare({ age: minimumAge, query: survivalQuery({ ...filters, snapshot: String(snapshot),
      ...(minimumAge == null ? {} : { minAge: String(minimumAge) }) }) });
  };
  const comparable = !!data?.ages.some((row) => row.days === age && row.enough) &&
    !!data.launchpadAges.some((row) => row.ages.some((cell) => cell.days === age && cell.enough));
  const list = tokens.data?.tokens ?? [];
  const options = {
    launchpads: [...new Set(list.map((row) => row.launchpad))].sort(),
    dexes: [...new Set(data?.flow.dexes.map((row) => row.name).filter((name) => name !== 'Others') ?? [])].sort(),
    sectors: [...new Set(list.map((row) => row.sector))].sort(),
  };
  return (
    <div className="flex flex-col gap-3">
      <PageHeader question={screenQuestion.survival} art={{ from: 'Launch cohort', to: 'Who still trades' }} title="Survival Study" description="What share of observed launches is still active at a chosen age, where it lasts longer, and which Golden, liquidity and exit signals came before a token faded."
        jump={data?.meta.asOf ? { to: '#launchpads', label: 'Compare launchpads' } : undefined}>
        <DateChip asOf={data?.meta.asOf ?? null} />
      </PageHeader>
      {error && <Empty>{(error as Error).message}</Empty>}
      {isLoading && <LoadingPanel title="Loading Survival Study…" detail="Reading launch observations by age, launchpad and sector." />}
      {data && (
        <>
          <ActiveAtAge data={data} age={age} onAge={changeAge} />
          <MarkerSurvival track={data.markers} />
          {data.outcomes && <DayLaterPanel id="day-later" table={data.outcomes} lead={data.depthText?.length ? <RegimeText lines={data.depthText} /> : undefined} />}
          {pools.data?.meta.asOf && <PoolFlowPanel id="liquidity-pools" data={pools.data} />}
          <Filters key={JSON.stringify(filters)} value={filters} onApply={setFilters} options={options} />
          <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]"><LaunchpadComparison data={data} age={age} filters={filters} onShare={comparable && snapshot != null ? () => openShare(age) : undefined} /><Curve data={data} /></div>
          <Insight data={data} onShare={() => openShare()} />
          <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]"><Flow data={data} /><Breakdown data={data} /></div>
          <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]"><Week data={data} /><Methodology data={data} /></div>
          <Attribution asOf={data.meta.asOf} />
          {share && <ShareDialog open onOpenChange={(open) => { if (!open) setShare(undefined); }} live={{
            api: `/api/survival/share?${share.query}`,
            link: `/api/share/survival?${share.query}`,
            path: `/survival?${share.query}${share.age == null ? '#study-insight' : '#launchpads'}`,
            title: share.age == null ? 'Share this survival study' : `Launchpad Comparison · ${share.age}d+`,
            filename: share.age == null ? 'token-pulse-survival.png' : `token-pulse-survival-${share.age}d.png`,
          }} />}
        </>
      )}
    </div>
  );
}
