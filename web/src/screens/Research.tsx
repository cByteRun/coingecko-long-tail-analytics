import { LoadingPanel } from '@/components/loading';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowRight, BadgeCheck, BarChart3, Bookmark, Check, FileText, Layers, MoreHorizontal, RefreshCw, Search, Share2, Target, Zap } from 'lucide-react';
import { Bar, ComposedChart, Line, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import type { ResearchReport, ResearchSummary, ResearchUpdate } from '@shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ShareDialog } from './ShareDialog';
import { Attribution, Empty, Finding, Findings, PageHeader, StateBadge, TokenAvatar, Marked, LifecycleReadCard } from '@/components/common';
import { PulseLogo } from '@/components/shell';
import { useResearch } from '@/lib/api';
import { methodology } from '@shared/methodology';
import { ago, count, date, dateTime, day, pct, pp, signedPct, usd } from '@/lib/format';
import { cn } from '@/lib/utils';

const value = (kpi: ResearchReport['kpis'][number]) => (kpi.format === 'usd' ? usd(kpi.value, 2) : kpi.format === 'pct' ? pct(kpi.value) : count(kpi.value));
const change = (kpi: ResearchReport['kpis'][number]) => (kpi.change == null ? '—' : kpi.changeFormat === 'pp' ? pp(kpi.change) : signedPct(kpi.change));

function Title({ report, className }: { report: ResearchSummary; className?: string }) {
  const [before, after] = report.title.split(report.highlight);
  return <h2 className={className}>{before}<span className="text-primary">{report.highlight}</span>{after}</h2>;
}

function Article({ report }: { report: ResearchReport }) {
  const now = report.update?.snapshots ? report.update.watch : null;
  const [lead, ...rest] = report.kpis;
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex h-8 items-center gap-2 rounded-lg border border-primary/50 bg-primary/10 px-3 text-[13px]"><FileText className="size-4" /> Research Brief</span>
        {report.tags.map((tag) => <span key={tag} className="h-7 rounded-md border bg-background/50 px-2.5 py-1 text-[12.5px]">{tag}</span>)}
        <span className="ml-auto flex gap-2">
          <Button variant="outline" size="icon" className="size-8" onClick={() => window.print()} aria-label="Print"><MoreHorizontal /></Button>
        </span>
      </div>
      <Title report={report} className="mt-4 text-[32px] leading-[1.12] font-bold tracking-tight" />
      <p className="mt-2.5 text-[15.5px] leading-snug text-foreground/85"><Marked text={report.dek} /></p>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-[13px]">
        <span className="grid size-9 place-items-center rounded-full border border-primary/40 bg-primary/10"><PulseLogo className="h-5 w-6" /></span>
        <b className="text-[14px]">Token Pulse Research</b><BadgeCheck className="size-4 text-primary" />
        <span>{date(report.asOf)}</span><span>· {report.readMinutes} min read</span>
        <span className="ml-auto text-foreground/80">Edition of {dateTime(report.asOf)} UTC · published as is</span>
      </div>
      <div className="mt-4 grid gap-5 rounded-xl border bg-background/30 p-4 2xl:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <div className="min-w-0 2xl:border-r 2xl:pr-5">
          <p className="text-[14px] font-semibold">{lead.label}</p>
          <p className="mt-1 flex items-center gap-3"><span className="text-[30px] leading-tight font-bold num">{value(lead)}</span>
            <span className={cn('rounded-md px-2 py-0.5 text-[12.5px] num', lead.change == null ? 'border text-muted-foreground' : lead.change >= 0 ? 'bg-alive/12 text-alive' : 'bg-zombie/14 text-zombie')}>{lead.change == null ? 'baseline' : change(lead)}</span></p>
          <div className="mt-3 flex flex-col divide-y divide-border/60 text-[12.5px]">
            {rest.map((kpi) => (
              <div key={kpi.label} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0 truncate text-foreground/85" title={kpi.label}>{kpi.label}</span><span className="flex shrink-0 gap-3"><b className="num">{value(kpi)}</b><span className={cn('w-14 text-right num', kpi.change == null ? 'text-muted-foreground' : kpi.change >= 0 ? 'text-alive' : 'text-zombie')}>{change(kpi)}</span></span></div>
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-col">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><p className="text-[14px] font-semibold">Trending Liquidity &amp; Volume (7D)</p>
            <span className="flex gap-3 text-[11.5px] text-foreground/85"><span className="flex items-center gap-1"><span className="size-2 rounded-full bg-primary" />Liquidity</span><span className="flex items-center gap-1"><span className="size-2 rounded-full bg-dormant" />Volume 24h</span></span></div>
          {report.series.length < 2 ? <Empty className="mt-3 min-h-[170px] flex-1">The chart fills with every hourly snapshot ({report.series.length} so far).</Empty> : (
            <ResponsiveContainer width="100%" height={190}>
              <ComposedChart data={report.series} margin={{ top: 10, right: 0, left: 0, bottom: 0 }}>
                <XAxis dataKey="t" tickFormatter={(t) => day(t)} tick={{ fill: '#93a89d', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={40} />
                <YAxis yAxisId="r" tickFormatter={(v) => usd(v, 1)} tick={{ fill: '#93a89d', fontSize: 11 }} axisLine={false} tickLine={false} width={52} domain={['auto', 'auto']} />
                <YAxis yAxisId="v" hide />
                <ChartTooltip contentStyle={{ background: '#0a1912', border: '1px solid #173326', fontSize: 12 }} labelFormatter={(t) => dateTime(t as number)} formatter={(v, name) => [usd(v as number, 2), name === 'reserve' ? 'Liquidity' : 'Volume 24h']} />
                <Bar isAnimationActive={false} yAxisId="v" dataKey="volume" fill="#6c4fc0" opacity={0.85} />
                <Line isAnimationActive={false} yAxisId="r" dataKey="reserve" stroke="#27e38a" strokeWidth={2.4} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <section><h3 className="flex items-center gap-2 text-[19px] font-semibold"><Zap className="size-5 text-primary" /> What happened</h3><p className="mt-1.5 text-[13.5px] leading-relaxed text-foreground/85">{report.whatHappened}</p></section>
          <section><h3 className="flex items-center gap-2 text-[19px] font-semibold"><BarChart3 className="size-5 text-primary" /> Why it matters</h3><Finding className="mt-2">{report.whyItMatters}</Finding></section>
          <Finding size="lg" label={<><Target className="size-3.5" /> Bottom line</>}><Marked text={report.bottomLine} /></Finding>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <section><h3 className="flex items-center gap-2 text-[19px] font-semibold"><Search className="size-5 text-primary" /> Evidence</h3>
            <ul className="mt-1.5 space-y-1.5 text-[13.5px] leading-snug">{report.evidence.map((item) => <li key={item.label} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" /><span><b>{item.label}</b> <Marked text={item.text} /></span></li>)}</ul></section>
          <section><h3 className="flex items-center gap-2 text-[19px] font-semibold"><Layers className="size-5 text-primary" /> Tokens to watch</h3>
            {report.watch.length === 0 ? <Empty className="mt-2">No Reviving or clean Alive tokens in this snapshot.</Empty> : (
              <div className="mt-2 overflow-x-auto scrollbar-thin"><table className="w-full min-w-[380px] table-fixed text-[12.5px]">
                <colgroup><col className="w-[30%]" /><col className="w-[19%]" />{now && <col className="w-[19%]" />}<col className="w-[13%]" /><col /></colgroup>
                <thead><tr className="border-b text-left text-[11.5px] whitespace-nowrap text-muted-foreground"><th className="py-2 font-medium">Token</th><th className="font-medium">In report</th>{now && <th className="font-medium">Now</th>}<th className="font-medium">24h</th><th className="font-medium">Why it's interesting</th></tr></thead>
                <tbody>{report.watch.map((row) => (
                  <tr key={row.mint} className="border-b border-border/50 last:border-0">
                    <td className="py-2 pr-2"><Link to={`/autopsy/${row.mint}`} className="flex min-w-0 items-center gap-2 hover:text-primary"><TokenAvatar image={row.image} mint={row.mint} symbol={row.symbol} size={26} /><span className="min-w-0 leading-tight"><b className="block truncate">{row.symbol.toUpperCase()}</b><span className="block truncate text-[11px] text-muted-foreground">{row.name}</span></span></Link></td>
                    <td><StateBadge state={row.state} /></td>
                    {now && <td>{now[row.mint] ? <StateBadge state={now[row.mint]!} /> : <span className="text-[11.5px] text-muted-foreground">not re-read</span>}</td>}
                    <td className={cn('font-semibold whitespace-nowrap num', (row.change ?? 0) >= 0 ? 'text-alive' : 'text-zombie')}>{signedPct(row.change)}</td>
                    <td className="py-2 text-[11.5px] leading-snug text-foreground/85"><Marked text={row.why} /></td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </section>
        </div>
      </div>
    </Card>
  );
}

/** What changed after publication. The report above stays as published; this panel follows the newest snapshot. */
function LiveUpdate({ update }: { update: ResearchUpdate }) {
  const chips = (items: { mint: string; symbol: string; image: string | null; now?: string }[]) => (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {items.slice(0, 8).map((item) => (
        <Link key={item.mint} to={`/autopsy/${item.mint}`} className="flex items-center gap-1.5 rounded-full border bg-background/60 py-0.5 pr-2.5 pl-0.5 text-[12px] hover:border-primary/50">
          <TokenAvatar image={item.image} mint={item.mint} symbol={item.symbol} size={20} />{item.symbol.toUpperCase()}{item.now && <span className="text-muted-foreground">→ {item.now}</span>}
        </Link>
      ))}
      {items.length > 8 && <span className="self-center text-[12px] text-muted-foreground">+{items.length - 8} more</span>}
    </div>
  );
  return (
    <Card className="border-ring/40 p-4" aria-labelledby="live-update">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="live-update" className="flex items-center gap-2 text-[16px] font-semibold"><RefreshCw className="size-4 text-ring" /> Since publication</h3>
        <span className="rounded-full border border-ring/40 bg-ring/10 px-2 py-0.5 text-[11.5px]">{count(update.snapshots)} newer snapshots · latest {dateTime(update.asOf)} UTC ({ago(update.asOf)})</span>
        {update.newer && <Link to={`/research/${update.newer.id}`} className="ml-auto flex items-center gap-1 text-[12.5px] font-medium text-primary hover:underline">Newer edition, {dateTime(update.newer.asOf)} UTC <ArrowRight className="size-3.5" /></Link>}
      </div>
      {update.snapshots > 0 && (
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border bg-background/40 px-3 py-2">
            <p className="text-[11.5px] text-muted-foreground">Trending Zombie count</p>
            <p className="text-[22px] font-bold num">{count(update.zombies.before)} <span className="text-muted-foreground">→</span> <span className="text-zombie">{count(update.zombies.after)}</span></p>
            <p className="text-[11px] text-muted-foreground num">of {count(update.zombies.beforeN)} → of {count(update.zombies.afterN)} tokens</p>
          </div>
          <div className="rounded-lg border bg-background/40 px-3 py-2 sm:col-span-2">
            <p className="text-[11.5px] text-muted-foreground">Reached Zombie since ({count(update.entered.length)})</p>
            {update.entered.length ? chips(update.entered) : <p className="mt-1 text-[12px] text-muted-foreground">None</p>}
            <p className="mt-2 text-[11.5px] text-muted-foreground">No longer Zombie ({count(update.left.length)})</p>
            {update.left.length ? chips(update.left) : <p className="mt-1 text-[12px] text-muted-foreground">None</p>}
          </div>
        </div>
      )}
      <Findings lines={update.text} kinds={['change', 'change', 'finding']} size="md" className="mt-3" />
    </Card>
  );
}

function Library({ items, current }: { items: ResearchSummary[]; current: string }) {
  return (
    <Card id="library" className="scroll-mt-16">
      <CardHeader><CardTitle className="text-[18px]"><Layers className="size-5 text-primary" /> Research Library</CardTitle><Link to="/research" className="text-[12.5px] text-primary underline underline-offset-2">Latest →</Link></CardHeader>
      <p className="px-4 text-[12.5px] text-foreground/80">Published editions. A new one is written every {methodology.reportEditionHours}h of snapshots; each stays as published.</p>
      <CardContent className="mt-2 flex flex-col divide-y divide-border/60">
        {items.map((item, index) => (
          <Link key={item.id} to={`/research/${item.id}`} className={cn('flex items-center gap-3 py-2.5 text-[13px] hover:text-primary', item.id === current && 'text-primary')}>
            <FileText className="size-5 shrink-0" />
            <span className="min-w-0 flex-1 truncate font-medium"><Marked text={item.title} /></span>
            <span className={cn('rounded px-1.5 py-0.5 text-[11px]', index === 0 ? 'bg-alive/20 text-alive' : 'bg-secondary')}>{index === 0 ? 'Latest' : 'Published'}</span>
            <span className="w-[104px] text-right text-[12px] text-foreground/80">{dateTime(item.asOf)}</span>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

export function Research() {
  const { id } = useParams();
  const [shareOpen, setShareOpen] = useState(false);
  const { data, error, isLoading } = useResearch(id);
  return (
    <div className="flex flex-col gap-3">
      <PageHeader art={{ from: 'Snapshots', to: 'Edition' }} title="Daily Research" description="Read a finding from a dated Solana snapshot and share its evidence."
        jump={data?.report ? { to: '#library', label: 'Browse past briefs' } : undefined}>
        <Button variant="outline" asChild><Link to="/saved"><Bookmark /> Saved drafts</Link></Button>
        <Button disabled={!data?.report} onClick={() => setShareOpen(true)}><Share2 /> Share brief</Button>
      </PageHeader>
      {error && <Empty>{(error as Error).message}</Empty>}
      {isLoading && <LoadingPanel title="Loading Daily Research…" detail="Reading the saved brief, snapshot evidence and report library." />}
      {data && !data.report && <Empty className="h-[300px]">The first report is written right after the first snapshot.</Empty>}
      {data?.report?.read && <LifecycleReadCard read={data.report.read} title="The read on this edition" question="What moved across trending Solana tokens, why, and what it means for a position." />}
      {data?.report && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-[minmax(0,1fr)_410px]">
          <div className="flex min-w-0 flex-col gap-3">
            {data.report.update && <LiveUpdate update={data.report.update} />}
            <Article report={data.report} />
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <Library items={data.library} current={data.report.id} />
          </div>
          <Attribution asOf={data.report.asOf} />
          <ShareDialog key={data.report.id} open={shareOpen} onOpenChange={setShareOpen} reportId={data.report.id} />
        </div>
      )}
    </div>
  );
}
