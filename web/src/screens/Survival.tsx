import { useState } from 'react';
import { Link } from 'react-router';
import { Activity, CalendarDays, CheckCircle2, Clock, ExternalLink, FileText, Grid2x2, Info, Layers, Rocket, Share2, Sparkles, Target, TrendingUp, Boxes } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import type { State, SurvivalStudy } from '@shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Attribution, Empty, InfoTip, PageHeader, stateColor } from '@/components/common';
import { useResearch, useSurvival, useTokens } from '@/lib/api';
import { count, pct } from '@/lib/format';
import { ChainSelect, DateChip } from './MarketPulse';
import { ShareDialog } from './ShareDialog';

const curveColors: Record<string, string> = { all: '#27e38a', ai: '#9b7bf0', meme: '#e8d13a' };

function Insight({ data, onShare }: { data: SurvivalStudy; onShare: () => void }) {
  const { aliveShare, zombieShare, dormantShare, launches, days, bestSector, bestRatio } = data.insight;
  return (
    <section className="panel-glow grid gap-6 px-7 py-4 lg:grid-cols-[1fr_auto]">
      <div>
        <p className="flex items-center gap-2 text-[14px] font-semibold text-primary"><Sparkles className="size-4" /> Study Insight</p>
        <h2 className="mt-1 text-[28px] leading-tight font-bold tracking-tight"><span className="text-primary">{pct(aliveShare)}</span> of Solana launchpad tokens are <b>still alive</b> in the cohort.</h2>
        <p className="mt-2 max-w-[760px] text-[14.5px] leading-snug text-foreground/85">
          Across {count(launches)} launches observed by Token Pulse in the last {days} days, {pct(aliveShare)} still trade organically on a DEX, {pct(zombieShare)} are zombie
          (trading but weak), and {pct(dormantShare)} are dormant.{bestSector && bestRatio ? ` Survival is ${bestRatio.toFixed(1)}× higher for ${bestSector} than for Meme tokens.` : ''}
        </p>
      </div>
      <div className="flex items-start gap-8 border-white/10 lg:border-l lg:pl-8">
        <div>
          <p className="flex items-center gap-2 text-[14px] font-semibold"><Info className="size-4" /> Key Takeaways</p>
          <ul className="mt-2 space-y-1.5 text-[13px]">{data.takeaways.map((text) => <li key={text} className="flex items-center gap-2"><CheckCircle2 className="size-4 text-primary" />{text}</li>)}</ul>
        </div>
        <div className="flex flex-col items-center gap-2 pt-3">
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
    <section className="panel flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="mr-auto flex items-center gap-3"><Target className="size-8 text-primary" /><div><p className="flex items-center gap-2 text-[17px] font-semibold">Cohort Exploration <InfoTip>Filters apply to the launch cohort: tokens Token Pulse first saw in new pools (and Megafilter launch samples with an Analyst key).</InfoTip></p><p className="text-[12.5px] text-foreground/80">Build and compare launch cohorts.</p></div></div>
      {fields.map(([key, label, Icon, items]) => (
        <div key={key} className="flex h-[52px] w-[150px] items-center gap-2 rounded-lg border bg-background/50 px-3">
          <Icon className="size-4 shrink-0" />
          <div className="min-w-0 flex-1"><p className="text-[11.5px] text-foreground/80">{label}</p>
            <Select value={draft[key] ?? items[0][0]} onValueChange={(next) => setDraft({ ...draft, [key]: next })}>
              <SelectTrigger className="h-6 w-full border-none bg-transparent px-0 text-[13.5px] shadow-none"><SelectValue /></SelectTrigger>
              <SelectContent>{items.map(([itemValue, itemLabel]) => <SelectItem key={itemValue} value={itemValue}>{itemLabel}</SelectItem>)}</SelectContent>
            </Select></div>
        </div>
      ))}
      <Button size="lg" className="h-[44px] px-8" onClick={() => onApply(draft)}>Apply</Button>
    </section>
  );
}

function Curve({ data }: { data: SurvivalStudy }) {
  const rows = data.curves[0]?.points.map((point, index) => ({ day: point.day, ...Object.fromEntries(data.curves.map((curve) => [curve.key, curve.points[index].share == null ? null : curve.points[index].share! * 100])) })) ?? [];
  const any = rows.some((row) => data.curves.some((curve) => (row as Record<string, unknown>)[curve.key] != null));
  return (
    <Card className="h-full">
      <CardHeader className="flex-col items-start gap-0">
        <div className="flex w-full items-center justify-between"><CardTitle><Activity className="size-5 text-primary" /> Survival Curve (Retention) <InfoTip>Share of launch-cohort tokens of at least that age that still trade organically (Alive, Reviving or Declining). A point needs 3+ tokens of that age.</InfoTip></CardTitle>
          <span className="flex gap-3 text-[11px]">{data.curves.map((curve) => <span key={curve.key} className="flex items-center gap-1"><span className="size-2 rounded-full" style={{ background: curveColors[curve.key] }} />{curve.label} (n={count(curve.n)})</span>)}</span></div>
        <CardDescription>Share of launch cohort that remains alive (active) over time.</CardDescription>
      </CardHeader>
      <CardContent className="mt-2">
        {!any ? <Empty className="h-[180px]">Collecting the cohort. Points appear once 3+ tokens reach each age.</Empty> : (
          <ResponsiveContainer width="100%" height={190}>
            <LineChart data={rows} margin={{ top: 8, right: 40, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#173326" vertical={false} />
              <XAxis dataKey="day" tick={{ fill: '#cfdcd5', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fill: '#93a89d', fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
              <ChartTooltip contentStyle={{ background: '#0a1912', border: '1px solid #173326', fontSize: 12 }} formatter={(value, name) => [value == null ? 'n/a' : `${(value as number).toFixed(1)}%`, data.curves.find((curve) => curve.key === name)?.label]} />
              {data.curves.map((curve) => <Line isAnimationActive={false} key={curve.key} dataKey={curve.key} stroke={curveColors[curve.key]} strokeWidth={2.4} connectNulls dot={{ r: 4, fill: '#fff', stroke: curveColors[curve.key] }}
                label={(props: { x?: number | string; y?: number | string; value?: unknown; index?: number }) => props.index === rows.length - 1 && typeof props.value === 'number' ? <text x={Number(props.x) + 8} y={Number(props.y) + 4} fill="#fff" fontSize={11.5}>{props.value.toFixed(1)}%</text> : <g />} />)}
            </LineChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

function LaunchpadComparison({ data }: { data: SurvivalStudy }) {
  return (
    <Card id="launchpads" className="h-full">
      <CardHeader className="flex-col items-start gap-0"><CardTitle><Layers className="size-5 text-primary" /> Launchpad Comparison <InfoTip>Launchpad from the mint suffix (pump, bonk, BAGS…) or the bonding-curve DEX.</InfoTip></CardTitle><CardDescription>Token outcomes by launchpad (launch cohort).</CardDescription></CardHeader>
      <CardContent className="mt-2">
        {data.launchpads.length === 0 ? <Empty className="h-[170px]">No launch cohort yet.</Empty> : (
          <Table>
            <TableHeader><TableRow><TableHead>Launchpad</TableHead><TableHead>Alive-Rate</TableHead>
              <TableHead colSpan={3}><span className="flex gap-6"><span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-alive" />Alive-Rate</span><span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-zombie" />Zombie-Rate</span><span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-dormant" />Dormancy</span></span></TableHead></TableRow></TableHeader>
            <TableBody>
              {data.launchpads.slice(0, 5).map((row) => {
                const parts = [[row.aliveRate, '#1fae69'], [row.zombieRate, '#a64253'], [row.dormantRate, '#6c4fc0']] as const;
                return (
                  <TableRow key={row.name}>
                    <TableCell className="font-medium"><span className="flex items-center gap-2"><Rocket className="size-4 text-primary" />{row.name}<span className="text-[11px] text-muted-foreground">n={row.tokens}</span></span></TableCell>
                    <TableCell className="font-semibold text-alive num">{pct(row.aliveRate)}</TableCell>
                    <TableCell colSpan={3} className="w-[55%]">
                      <span className="flex h-[22px] overflow-hidden rounded-md text-[12px] font-semibold">
                        {parts.map(([value, color], index) => (value ?? 0) > 0 && <span key={index} className="grid place-items-center num" style={{ width: `${(value ?? 0) * 100}%`, background: color }}>{(value ?? 0) >= 0.12 ? pct(value) : ''}</span>)}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function Flow({ data }: { data: SurvivalStudy }) {
  const { launchpads, dexes, states, links, total } = data.flow;
  if (!total) return <Card className="h-full"><CardHeader><CardTitle>Cohort Flow: Launchpad → DEX → Lifecycle State</CardTitle></CardHeader><CardContent><Empty className="h-[220px]">No launch cohort yet.</Empty></CardContent></Card>;
  const W = 640;
  const H = 210;
  const columns = [{ x: 8, w: 150, nodes: launchpads.map((n) => ({ name: n.name, count: n.count })) }, { x: 268, w: 150, nodes: dexes.map((n) => ({ name: n.name, count: n.count })) }, { x: 500, w: 132, nodes: states.map((n) => ({ name: n.state, count: n.count })) }];
  const gap = 6;
  const usable = H - gap * (Math.max(...columns.map((column) => column.nodes.length)) - 1) - 24;
  const layout = columns.map((column) => {
    let y = 0;
    return column.nodes.map((node) => {
      const h = Math.max(22, (node.count / total) * usable);
      const box = { ...node, x: column.x, y, w: column.w, h };
      y += h + gap;
      return box;
    });
  });
  const out = new Map<string, number>();
  const into = new Map<string, number>();
  const ribbons = links.map((link) => {
    const from = layout[link.layer].find((node) => node.name === link.from)!;
    const to = layout[link.layer + 1].find((node) => node.name === link.to)!;
    if (!from || !to) return null;
    const thickness = Math.max(1.5, (link.count / total) * usable);
    const fy = from.y + (out.get(`${link.layer}:${from.name}`) ?? 0);
    const ty = to.y + (into.get(`${link.layer}:${to.name}`) ?? 0);
    out.set(`${link.layer}:${from.name}`, (out.get(`${link.layer}:${from.name}`) ?? 0) + thickness);
    into.set(`${link.layer}:${to.name}`, (into.get(`${link.layer}:${to.name}`) ?? 0) + thickness);
    const x1 = from.x + from.w;
    const x2 = to.x;
    const mid = (x1 + x2) / 2;
    const color = link.layer === 1 ? stateColor[link.to as State] ?? '#27e38a' : '#27e38a';
    return <path key={`${link.layer}${link.from}${link.to}`} d={`M${x1} ${fy} C${mid} ${fy},${mid} ${ty},${x2} ${ty} L${x2} ${ty + thickness} C${mid} ${ty + thickness},${mid} ${fy + thickness},${x1} ${fy + thickness}Z`} fill={color} opacity={0.28} />;
  });
  return (
    <Card className="h-full">
      <CardHeader className="flex-col items-start gap-0"><CardTitle><Activity className="size-5 text-primary" /> Cohort Flow: Launchpad → DEX → Lifecycle State <InfoTip>Launchpad of each cohort token, the DEX of its main pool now and its current state. Alive includes Reviving and Declining.</InfoTip></CardTitle><CardDescription>Token cohort flow from launchpads to DEXs and current lifecycle states.</CardDescription></CardHeader>
      <CardContent className="mt-2">
        <div className="mb-1 grid grid-cols-[158px_1fr_150px_1fr_132px] text-center text-[12px] font-medium"><span>Launchpad ({count(total)})</span><span /><span>DEX ({count(total)})</span><span /><span>Current Lifecycle</span></div>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
          {ribbons}
          {layout.flatMap((column, index) => column.map((node) => {
            const color = index === 2 ? stateColor[node.name as State] ?? '#27e38a' : '#27e38a';
            return (
              <g key={`${index}${node.name}`}>
                <rect x={node.x} y={node.y} width={node.w} height={node.h} rx={6} fill="#0b1c14" stroke={color} strokeOpacity={index === 0 && node === column[0] || index === 2 ? 0.9 : 0.35} />
                <text x={node.x + 10} y={node.y + Math.min(node.h / 2, 15) + 1} fill="#eef5f1" fontSize={11.5} fontWeight={600}>{node.name}</text>
                {node.h >= 30 && <text x={node.x + 10} y={node.y + 28} fill="#cfdcd5" fontSize={10.5}>{count(node.count)} ({pct(node.count / total)})</text>}
                {node.h < 30 && <text x={node.x + node.w - 8} y={node.y + Math.min(node.h / 2, 15) + 1} textAnchor="end" fill="#cfdcd5" fontSize={10.5}>{count(node.count)}</text>}
              </g>
            );
          }))}
        </svg>
      </CardContent>
    </Card>
  );
}

function Breakdown({ data }: { data: SurvivalStudy }) {
  return (
    <Card className="h-full">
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
      <CardHeader><CardTitle className="text-[18px]"><FileText className="size-5 text-primary" /> What changed this week</CardTitle><span className="rounded-md border px-2 py-0.5 text-[12px]">Vs. prior 7 days</span></CardHeader>
      <CardContent className="mt-2 grid gap-5 md:grid-cols-[1fr_210px]">
        <div className="flex gap-4">
          <span className="grid size-16 shrink-0 place-items-center rounded-xl border border-primary/40 bg-primary/10"><TrendingUp className="size-8 text-primary" /></span>
          <div><p className="text-[16px] font-semibold">{data.week.headline}</p><p className="mt-1 text-[12.5px] leading-snug text-foreground/85">{data.week.text}</p></div>
        </div>
        <div className="flex flex-col gap-1.5 border-white/10 md:border-l md:pl-4">
          {data.week.rows.map((row) => (
            <div key={row.label} className="flex items-end justify-between">
              <span><span className="block text-[12px] text-foreground/80">{row.label}</span><span className="text-[17px] font-semibold num">{pct(row.value)}</span></span>
              <span className={row.deltaPp == null ? 'text-[12px] text-muted-foreground' : 'rounded-md bg-alive/12 px-2 py-0.5 text-[12px] text-alive num'}>{row.deltaPp == null ? 'baseline' : `${row.deltaPp >= 0 ? '▲ +' : '▼ '}${row.deltaPp.toFixed(1)} pp`}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function Methodology({ data }: { data: SurvivalStudy }) {
  const items = [
    'Data: Solana pools, trades and token categories from the CoinGecko onchain API, stored as hourly snapshots in Postgres.',
    `Survival: "Alive" = organic trading (Alive, Reviving, Declining); "Zombie" = 3+ of 5 zombie signals; "Dormant" = no trades in 24h. Methodology ${data.meta.methodology}.`,
    'Limits: the cohort starts with Token Pulse observation, so D30 and D90+ fill over time. CoinGecko coverage, labeling lag and migrations apply.',
  ];
  return (
    <Card className="h-full">
      <CardHeader><CardTitle className="text-[18px]"><Boxes className="size-5 text-primary" /> Methodology &amp; Limits <InfoTip>Thresholds are heuristics until calibrated on validation/labels.csv.</InfoTip></CardTitle></CardHeader>
      <CardContent className="mt-2 flex flex-col gap-2">{items.map((text) => <p key={text} className="flex gap-2.5 text-[12.5px] leading-snug"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />{text}</p>)}</CardContent>
    </Card>
  );
}

export function Survival() {
  const [filters, setFilters] = useState<Record<string, string>>({ days: '90' });
  const [share, setShare] = useState(false);
  const { data, error, isLoading } = useSurvival(filters);
  const tokens = useTokens();
  const research = useResearch();
  const list = tokens.data?.tokens ?? [];
  const options = {
    launchpads: [...new Set(list.map((row) => row.launchpad))].sort(),
    dexes: [...new Set(data?.flow.dexes.map((row) => row.name).filter((name) => name !== 'Others') ?? [])].sort(),
    sectors: [...new Set(list.map((row) => row.sector))].sort(),
  };
  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Survival Study" description="Launchpad-to-DEX survival across Solana — cohort analysis, retention, and what drives long-term token viability.">
        <DateChip asOf={data?.meta.asOf ?? null} />
        <ToggleGroup type="single" value={filters.days} onValueChange={(value) => value && setFilters({ ...filters, days: value })}>
          {[['1', '1D'], ['7', '7D'], ['30', '30D'], ['90', '90D']].map(([value, label]) => <ToggleGroupItem key={value} value={value}>{label}</ToggleGroupItem>)}
        </ToggleGroup>
        <ChainSelect />
      </PageHeader>
      {error && <Empty>{(error as Error).message}</Empty>}
      {isLoading && <Empty className="h-[300px]">Loading the launch cohort…</Empty>}
      {data && (
        <>
          <Insight data={data} onShare={() => setShare(true)} />
          <Filters key={JSON.stringify(filters)} value={filters} onApply={setFilters} options={options} />
          <div className="grid gap-3 xl:grid-cols-[1fr_0.84fr]"><Curve data={data} /><LaunchpadComparison data={data} /></div>
          <div className="grid gap-3 xl:grid-cols-[1fr_0.92fr]"><Flow data={data} /><Breakdown data={data} /></div>
          <div className="grid gap-3 xl:grid-cols-[1.18fr_0.92fr]"><Week data={data} /><Methodology data={data} /></div>
          <Attribution asOf={data.meta.asOf} />
          {research.data?.report && <ShareDialog open={share} onOpenChange={setShare} reportId={research.data.report.id} />}
        </>
      )}
    </div>
  );
}
