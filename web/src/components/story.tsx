import { Link } from 'react-router';
import { ArrowRight, BarChart3, History } from 'lucide-react';
import { Area, AreaChart, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import type { Autopsy, LifecycleStory as Story, State } from '@shared/types';
import { methodology } from '@shared/methodology';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Empty, Finding, InfoTip, Marked, StateBadge, chartTooltipAppearance, stateColor } from '@/components/common';
import { count, dateTime, day, pct, time, usd } from '@/lib/format';
import { cn } from '@/lib/utils';

type Point = Story['points'][number];

/** One metric over the story's time axis. */
function Row({ label, value, children }: { label: string; value: string; children: React.ReactElement }) {
  return (
    <div className="grid grid-cols-[132px_minmax(0,1fr)] items-center gap-2 border-t border-border/40 py-1">
      <div className="min-w-0">
        <p className="truncate text-[11.5px] text-muted-foreground">{label}</p>
        <p className="text-[13px] font-semibold num">{value}</p>
      </div>
      <div className="h-[52px]">
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

const axis = (domain: [number, number]) => <XAxis type="number" dataKey="t" domain={domain} hide />;
const moveLines = (moves: Story['moves']) => moves.map((move) => (
  <ReferenceLine key={move.t} x={move.t} stroke={stateColor[move.to]} strokeDasharray="3 3" strokeWidth={1.5} />
));
const tooltip = (format: (value: number) => string) => (
  <ChartTooltip {...chartTooltipAppearance} labelFormatter={(t) => `${dateTime(t as number)} UTC`} formatter={(value) => [format(value as number), '']} separator="" />
);

/** Moves get a text label from the newest back, skipping one that would overlap the next labeled move. */
function labeled(moves: Story['moves'], x: (t: number) => number) {
  let next = Infinity;
  return [...moves].reverse().map((move) => {
    const label = next - x(move.t) >= 9;
    if (label) next = x(move.t);
    return { move, label };
  }).reverse();
}

/** State of each snapshot as a ribbon: each segment lasts until the next observation. */
function Ribbon({ points, domain, moves }: { points: Point[]; domain: [number, number]; moves: Story['moves'] }) {
  const span = Math.max(1, domain[1] - domain[0]);
  const x = (t: number) => ((t - domain[0]) / span) * 100;
  return (
    <div className="grid grid-cols-[132px_minmax(0,1fr)] items-center gap-2">
      <p className="text-[11.5px] text-muted-foreground">State per snapshot</p>
      <div className="relative pt-6 pb-5">
        <div className="relative h-6 overflow-hidden rounded-md bg-muted" role="img"
          aria-label={points.map((point) => `${dateTime(point.t)} ${point.state}`).join(', ')}>
          {points.map((point, index) => {
            const end = points[index + 1]?.t ?? domain[1];
            return <span key={point.t} title={`${dateTime(point.t)} UTC · ${point.state}`} className="absolute inset-y-0"
              style={{ left: `${x(point.t)}%`, width: `${Math.max(0.6, x(end) - x(point.t))}%`, background: stateColor[point.state] }} />;
          })}
        </div>
        {labeled(moves, x).map(({ move, label }) => (
          <span key={move.t} className={cn('absolute top-0 whitespace-nowrap text-[10.5px] font-semibold', x(move.t) > 88 ? '-translate-x-full' : x(move.t) > 8 && '-translate-x-1/2')}
            style={{ left: `${x(move.t)}%`, color: stateColor[move.to] }} title={`${dateTime(move.t)} UTC · ${move.from} → ${move.to}`}>
            {label ? `▾ ${move.to}` : '▾'}
          </span>
        ))}
        <span className="absolute bottom-0 left-0 text-[10.5px] text-muted-foreground">{day(domain[0])} {time(domain[0])}</span>
        <span className="absolute right-0 bottom-0 text-[10.5px] text-muted-foreground">{day(domain[1])} {time(domain[1])}</span>
      </div>
    </div>
  );
}

/**
 * Token Autopsy's main block: the token over time. Every number and sentence comes from `story`, `lastMove`,
 * `exit.trend` and `summary` on the API. The Exit bands use the methodology limits.
 */
export function LifecycleStory({ data, moveShown = false }: { data: Autopsy; /** The move and its table are shown above, in the verdict. */ moveShown?: boolean }) {
  const { story, lastMove, token } = data;
  const points = story.points;
  const domain: [number, number] = points.length ? [points[0].t, points.at(-1)!.t] : [0, 1];
  const last = points.at(-1);
  const maxShare = Math.max(methodology.exit.medium * 1.6, ...points.map((point) => point.positionShare ?? 0));
  const shareTop = Math.min(maxShare, methodology.exit.medium * 6);
  const outlook = data.summary[2]?.text;
  const [peerFilter, peerValue, peerLabel] = token.sector !== 'Unclassified'
    ? ['sector', token.sector, `Compare ${token.sector} tokens`]
    : token.launchpad !== 'Direct DEX' ? ['launchpad', token.launchpad, `Compare ${token.launchpad} launches`] : ['state', token.state, `Compare ${token.state} tokens`];
  const symbol = `$${token.symbol.toUpperCase()}`;
  const area = (key: keyof Point, color: string, format: (value: number) => string) => (rows: Point[]) => (
    <AreaChart data={rows} margin={{ top: 4, right: 4, bottom: 2, left: 4 }}>
      {axis(domain)}<YAxis hide domain={[0, 'auto']} />
      {moveLines(story.moves)}{tooltip(format)}
      <Area isAnimationActive={false} type="monotone" dataKey={key} stroke={color} strokeWidth={2} fill={color} fillOpacity={0.16} connectNulls dot={false} />
    </AreaChart>
  );

  return (
    <Card id="status-timeline" tabIndex={-1} className="panel-glow scroll-mt-16 border-primary/40 focus-visible:outline-2 focus-visible:outline-primary">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle><History className="size-5 text-primary" /> Lifecycle Story
            <InfoTip>The token over time: one point per Token Pulse snapshot that read its main pool. Dashed lines mark recorded moves between states. The position row holds one position fixed, the holder estimate or the reference position, so its change comes from the reserve alone. Estimate by reserve.</InfoTip></CardTitle>
          <CardDescription>How {symbol} moved between lifecycle states across {count(points.length)} snapshots, and what followed.</CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {lastMove ? <><StateBadge state={lastMove.from} icon className="text-[13px]" /><ArrowRight className="size-4 text-muted-foreground" /><StateBadge state={lastMove.to} icon className="text-[13px]" /></>
            : <StateBadge state={token.state} icon className="text-[13px]" />}
          {story.since && <span className="ml-1 rounded-full border px-2.5 py-0.5 text-[12px] num">{count(story.since.snapshots)} snapshots · {story.since.hours}h since</span>}
        </div>
      </CardHeader>
      <CardContent className="mt-2 grid gap-4 min-[1200px]:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          {points.length < 2 ? <Empty className="h-[220px]">One observation so far. The story grows with each snapshot that reads this pool.</Empty> : (
            <>
              <Ribbon points={points} domain={domain} moves={story.moves} />
              <Row label="Pool reserve" value={usd(last?.reserve)}>{area('reserve', 'var(--dormant)', (value) => usd(value))(points)}</Row>
              <Row label="Volume 24h" value={usd(last?.volume24h)}>{area('volume24h', 'var(--alive)', (value) => usd(value))(points)}</Row>
              <Row label="Wallets 24h" value={count(last?.wallets24h)}>{area('wallets24h', 'var(--reviving)', (value) => count(value))(points)}</Row>
              <Row label={`Zombie signals (of ${methodology.signalCount})`} value={count(last?.score)}
>{(
                  <LineChart data={points} margin={{ top: 4, right: 4, bottom: 2, left: 4 }}>
                    {axis(domain)}<YAxis hide domain={[0, methodology.signalCount]} />
                    <ReferenceArea y1={methodology.zombieScore} y2={methodology.signalCount} fill="var(--zombie)" fillOpacity={0.12} />
                    {moveLines(story.moves)}{tooltip((value) => `${count(value)} signals`)}
                    <Line isAnimationActive={false} type="stepAfter" dataKey="score" stroke="var(--zombie)" strokeWidth={2} dot={false} />
                  </LineChart>
                )}</Row>
              <Row label={`${usd(story.position.usd)} ${story.position.basis === 'holder' ? 'holder' : 'position'} / reserve`} value={pct(last?.positionShare)}
>{(
                  <LineChart data={points.map((row) => ({ ...row, positionShare: row.positionShare == null ? null : Math.min(row.positionShare, shareTop) }))} margin={{ top: 4, right: 4, bottom: 2, left: 4 }}>
                    {axis(domain)}<YAxis hide domain={[0, shareTop]} />
                    <ReferenceArea y1={0} y2={methodology.exit.high} fill="var(--alive)" fillOpacity={0.1} />
                    <ReferenceArea y1={methodology.exit.high} y2={methodology.exit.medium} fill="var(--declining)" fillOpacity={0.12} />
                    <ReferenceArea y1={methodology.exit.medium} y2={shareTop} fill="var(--zombie)" fillOpacity={0.1} />
                    {moveLines(story.moves)}{tooltip((value) => pct(value))}
                    <Line isAnimationActive={false} type="monotone" dataKey="positionShare" stroke="#f0f8f4" strokeWidth={2} dot={false} connectNulls />
                  </LineChart>
                )}</Row>
              <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                <span>Position bands: <b className="text-alive">High</b> to {pct(methodology.exit.high)} · <b className="text-declining">Medium</b> to {pct(methodology.exit.medium)} · <b className="text-zombie">Low</b> above</span>
                <span>Shaded signals: Zombie at {methodology.zombieScore} of {methodology.signalCount}</span>
              </p>
            </>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          {moveShown ? null : lastMove ? (
            <div className="rounded-lg border bg-background/55 p-3">
              <p className="text-[12.5px] font-semibold">The last move <span className="font-normal text-muted-foreground">· {dateTime(lastMove.at)} UTC</span></p>
              <table className="mt-2 w-full text-[12px]">
                <thead><tr className="text-[10.5px] text-muted-foreground">
                  <th className="text-left font-normal">Metric</th>
                  <th className="text-right font-normal">Before</th>
                  <th className="text-right font-normal" style={{ color: stateColor[lastMove.to as State] }}>At move</th>
                  <th className="text-right font-normal">Now</th>
                </tr></thead>
                <tbody>
                  {story.compare.map((row) => (
                    <tr key={row.label} className="border-t border-border/40">
                      <td className="py-1 text-foreground/85">{row.label}</td>
                      <td className="py-1 text-right text-muted-foreground num">{row.before ?? '—'}</td>
                      <td className="py-1 text-right font-semibold num">{row.at ?? '—'}</td>
                      <td className={cn('py-1 text-right num', row.now !== row.at && 'text-primary')}>{row.now}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {lastMove.reason && <Finding kind="change" size="sm" label={`Why it moved to ${lastMove.to}`} className="mt-2"><Marked text={lastMove.reason} /></Finding>}
            </div>
          ) : <Finding kind="caveat" size="sm" label="No recorded move"><Marked text={token.why} /></Finding>}
          {story.text.map((line, index) => <Finding key={index} size="sm" label={index ? 'Reserve since' : lastMove ? 'Since the move' : 'Since the first observation'}><Marked text={line} /></Finding>)}
          {data.exit.trend && <Finding kind={data.exit.trend.now.level === 'Low' ? 'risk' : 'finding'} size="sm" label="Exit over time"><Marked text={data.exit.trend.text} /></Finding>}
          {/* A distance to rules, not a forecast: rules that compare two snapshots are read again at the next one. */}
          {outlook && <Finding size="sm" label="Conditions for a different state"><Marked text={outlook} /></Finding>}
          <Link to={`/screener?${new URLSearchParams({ [peerFilter]: peerValue })}`} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
            <BarChart3 className="size-3.5" /> {peerLabel} <ArrowRight className="size-3" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
