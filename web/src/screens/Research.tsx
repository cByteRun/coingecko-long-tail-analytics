import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, BarChart3, Bookmark, CalendarClock, Check, Code2, FileText, Image, Layers, Link2, MoreHorizontal, Pencil, RefreshCw, Search, Share2, Star, Target, Zap } from 'lucide-react';
import { Bar, ComposedChart, Line, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import type { ResearchReport, ResearchSummary } from '@shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Attribution, Empty, PageHeader, StateBadge, TokenAvatar } from '@/components/common';
import { PulseLogo } from '@/components/shell';
import { post, useResearch } from '@/lib/api';
import { count, date, dateTime, day, pct, pp, researchPng, researchPost, signedPct, usd } from '@/lib/format';
import { cn } from '@/lib/utils';

const value = (kpi: ResearchReport['kpis'][number]) => (kpi.format === 'usd' ? usd(kpi.value, 2) : kpi.format === 'pct' ? pct(kpi.value) : count(kpi.value));
const change = (kpi: ResearchReport['kpis'][number]) => (kpi.change == null ? '—' : kpi.changeFormat === 'pp' ? pp(kpi.change) : signedPct(kpi.change));

function Title({ report, className }: { report: ResearchSummary; className?: string }) {
  const [before, after] = report.title.split(report.highlight);
  return <h2 className={className}>{before}<span className="text-primary">{report.highlight}</span>{after}</h2>;
}

function Article({ report }: { report: ResearchReport }) {
  const [saved, setSaved] = useState(() => localStorage.getItem('saved-report') === report.id);
  const [lead, ...rest] = report.kpis;
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex h-8 items-center gap-2 rounded-lg border border-primary/50 bg-primary/10 px-3 text-[13px]"><FileText className="size-4" /> Research Brief</span>
        {report.tags.map((tag) => <span key={tag} className="h-7 rounded-md border bg-background/50 px-2.5 py-1 text-[12.5px]">{tag}</span>)}
        <span className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={() => { localStorage.setItem('saved-report', report.id); setSaved(true); }}><Star className={cn(saved && 'fill-primary text-primary')} /> {saved ? 'Saved' : 'Save'}</Button>
          <Button variant="outline" size="icon" className="size-8" onClick={() => window.print()} aria-label="Print"><MoreHorizontal /></Button>
        </span>
      </div>
      <Title report={report} className="mt-4 text-[32px] leading-[1.12] font-bold tracking-tight" />
      <p className="mt-2.5 text-[15.5px] leading-snug text-foreground/85">{report.dek}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-[13px]">
        <span className="grid size-9 place-items-center rounded-full border border-primary/40 bg-primary/10"><PulseLogo className="h-5 w-6" /></span>
        <b className="text-[14px]">Token Pulse Research</b><BadgeCheck className="size-4 text-primary" />
        <span>{date(report.asOf)}</span><span>· {report.readMinutes} min read</span>
        <span className="ml-auto text-foreground/80">Snapshot {dateTime(report.asOf)} UTC · immutable</span>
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
          <section><h3 className="flex items-center gap-2 text-[19px] font-semibold"><BarChart3 className="size-5 text-primary" /> Why it matters</h3><p className="mt-1.5 text-[13.5px] leading-relaxed text-foreground/85">{report.whyItMatters}</p></section>
          <section className="rounded-xl border border-primary/50 bg-primary/8 p-4"><h3 className="flex items-center gap-2 text-[19px] font-semibold"><Target className="size-5 text-primary" /> Bottom line</h3><p className="mt-1.5 text-[17px] leading-snug">{report.bottomLine}</p></section>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <section><h3 className="flex items-center gap-2 text-[19px] font-semibold"><Search className="size-5 text-primary" /> Evidence</h3>
            <ul className="mt-1.5 space-y-1.5 text-[13.5px] leading-snug">{report.evidence.map((item) => <li key={item.label} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" /><span><b>{item.label}</b> {item.text}</span></li>)}</ul></section>
          <section><h3 className="flex items-center gap-2 text-[19px] font-semibold"><Layers className="size-5 text-primary" /> Tokens to watch</h3>
            {report.watch.length === 0 ? <Empty className="mt-2">No Reviving or clean Alive tokens in this snapshot.</Empty> : (
              <div className="mt-2 overflow-x-auto scrollbar-thin"><table className="w-full min-w-[380px] table-fixed text-[12.5px]">
                <colgroup><col className="w-[34%]" /><col className="w-[19%]" /><col className="w-[17%]" /><col /></colgroup>
                <thead><tr className="border-b text-left text-[11.5px] whitespace-nowrap text-muted-foreground"><th className="py-2 font-medium">Token</th><th className="font-medium">Lifecycle</th><th className="font-medium">24h</th><th className="font-medium">Why it's interesting</th></tr></thead>
                <tbody>{report.watch.map((row) => (
                  <tr key={row.mint} className="border-b border-border/50 last:border-0">
                    <td className="py-2 pr-2"><Link to={`/autopsy/${row.mint}`} className="flex min-w-0 items-center gap-2 hover:text-primary"><TokenAvatar image={row.image} symbol={row.symbol} size={26} /><span className="min-w-0 leading-tight"><b className="block truncate">{row.symbol.toUpperCase()}</b><span className="block truncate text-[11px] text-muted-foreground">{row.name}</span></span></Link></td>
                    <td><StateBadge state={row.state} /></td>
                    <td className={cn('font-semibold whitespace-nowrap num', (row.change ?? 0) >= 0 ? 'text-alive' : 'text-zombie')}>{signedPct(row.change)}</td>
                    <td className="py-2 text-[11.5px] leading-snug text-foreground/85">{row.why}</td>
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

function CardPreview({ report }: { report: ResearchReport }) {
  const [before, after] = report.title.split(report.highlight);
  return (
    <div className="relative overflow-hidden rounded-xl border border-primary/40 bg-[radial-gradient(400px_200px_at_90%_60%,rgba(39,227,138,.25),transparent_70%),linear-gradient(160deg,#071a11,#0a2a1b)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-1 text-[11.5px]"><span className="flex items-center gap-1.5 text-[14px] font-bold"><PulseLogo className="h-4 w-6" /> Token Pulse</span><span>Solana Research Brief · {date(report.asOf)}</span></div>
      <p className="mt-3 text-[22px] leading-tight font-bold">{before}<span className="text-primary">{report.highlight}</span>{after}</p>
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {report.kpis.slice(0, 3).map((kpi) => (
          <div key={kpi.label} className="min-w-0 rounded-lg border border-primary/30 bg-black/30 px-1.5 py-1.5"><p title={kpi.label} className="flex min-h-8 items-center text-[10.5px] leading-tight text-foreground/80">{kpi.label}</p>
            <p className="flex flex-wrap items-baseline gap-x-1.5"><b className="text-[clamp(0.75rem,1vw,1.0625rem)] [overflow-wrap:anywhere] num">{value(kpi)}</b><span className="text-[10.5px] text-alive num">{change(kpi)}</span></p></div>
        ))}
      </div>
      <p className="mt-2 text-[10.5px] text-foreground/70">Data: CoinGecko API</p>
    </div>
  );
}

function ShareExport({ report, onRegenerate, regenerating }: { report: ResearchReport; onRegenerate: () => void; regenerating: boolean }) {
  const [copied, setCopied] = useState('');
  const link = `${location.origin}/research/${report.id}`;
  const text = researchPost(report.post, link);
  const png = researchPng(report.id);
  const copy = async (content: string, what: string) => { await navigator.clipboard.writeText(content); setCopied(what); setTimeout(() => setCopied(''), 1400); };
  const embed = `<iframe src="${link}" width="600" height="400" title="${report.title}"></iframe>`;
  return (
    <Card id="share" className="p-3.5">
      <div className="flex items-start gap-3"><Share2 className="mt-1 size-6 text-primary" /><div><p className="text-[18px] font-semibold">Share &amp; Export</p><p className="text-[12.5px] text-foreground/80">Turn this research into a shareable post, visual, or report.</p></div></div>
      <Tabs defaultValue="card" className="mt-3">
        <TabsList className="h-auto w-full flex-wrap"><TabsTrigger value="card">Share Card</TabsTrigger><TabsTrigger value="x">X / Twitter Post</TabsTrigger><TabsTrigger value="export">Export</TabsTrigger></TabsList>
        <TabsContent value="card" className="flex flex-col gap-3">
          <CardPreview report={report} />
          <div className="flex flex-wrap gap-2 [&>*]:flex-1">
            <Button onClick={onRegenerate} disabled={regenerating}><RefreshCw className={cn(regenerating && 'animate-spin')} /> Regenerate Card</Button>
            <Button variant="outline" asChild><a href={png} target="_blank" rel="noreferrer"><Pencil /> Open PNG</a></Button>
          </div>
        </TabsContent>
        <TabsContent value="x"><img src={png} alt="Share card PNG" className="w-full rounded-lg border" /></TabsContent>
        <TabsContent value="export" className="text-[12.5px] text-foreground/85">PNG card 1200×675 for X, PDF via print, permanent link and embed code. Every export carries CoinGecko attribution and the snapshot time.</TabsContent>
      </Tabs>
      <div className="mt-3 rounded-xl border p-3">
        <div className="flex items-center justify-between text-[13px]"><span className="flex items-center gap-2 font-semibold"><span className="text-[16px] font-black">𝕏</span> X / Twitter Post Preview</span></div>
        <div className="mt-2 flex gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full border border-primary/40 bg-primary/10"><PulseLogo className="h-4 w-6" /></span>
          <div className="min-w-0 text-[13px]">
            <p><b>Token Pulse</b> <BadgeCheck className="inline size-3.5 text-primary" /> <span className="text-foreground/70">@TokenPulse</span></p>
            <p className="mt-0.5 whitespace-pre-wrap [overflow-wrap:anywhere] leading-snug">{text}</p>
            <a href={link} className="mt-2 flex overflow-hidden rounded-lg border">
              <img src={png} alt="" className="h-[74px] w-[130px] shrink-0 object-contain" />
              <span className="min-w-0 p-2 text-[11.5px] leading-tight"><b className="block truncate">{report.title}</b><span className="line-clamp-2 text-foreground/75">{report.dek}</span><span className="block truncate text-primary">{link.replace(/^https?:\/\//, '')}</span></span>
            </a>
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5 [&>*]:flex-1">
        <Button variant="outline" size="sm" asChild><a href={png} download={`token-pulse-${report.asOf.slice(0, 10)}.png`}><Image /> PNG</a></Button>
        <Button variant="outline" size="sm" onClick={() => window.print()}><FileText /> PDF</Button>
        <Button variant="outline" size="sm" onClick={() => copy(link, 'link')}><Link2 /> {copied === 'link' ? 'Copied' : 'Link'}</Button>
        <Button variant="outline" size="sm" onClick={() => copy(embed, 'embed')}><Code2 /> {copied === 'embed' ? 'Copied' : 'Embed'}</Button>
        <Button size="sm" asChild><a href={`https://x.com/intent/tweet?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><CalendarClock /> Post</a></Button>
      </div>
    </Card>
  );
}

function Library({ items, current }: { items: ResearchSummary[]; current: string }) {
  return (
    <Card id="library">
      <CardHeader><CardTitle className="text-[18px]"><Layers className="size-5 text-primary" /> Research Library</CardTitle><Link to="/research" className="text-[12.5px] text-primary underline underline-offset-2">Latest →</Link></CardHeader>
      <p className="px-4 text-[12.5px] text-foreground/80">Your published briefs, one immutable report per snapshot day.</p>
      <CardContent className="mt-2 flex flex-col divide-y divide-border/60">
        {items.map((item, index) => (
          <Link key={item.id} to={`/research/${item.id}`} className={cn('flex items-center gap-3 py-2.5 text-[13px] hover:text-primary', item.id === current && 'text-primary')}>
            <FileText className="size-5 shrink-0" />
            <span className="min-w-0 flex-1 truncate font-medium">{item.title}</span>
            <span className={cn('rounded px-1.5 py-0.5 text-[11px]', index === 0 ? 'bg-alive/20 text-alive' : 'bg-secondary')}>{index === 0 ? 'Latest' : 'Published'}</span>
            <span className="w-[88px] text-right text-[12px] text-foreground/80">{date(item.asOf)}</span>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

export function Research() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data, error, isLoading } = useResearch(id);
  const regenerate = useMutation({
    mutationFn: () => post<ResearchReport>('/api/research'),
    onSuccess: async (report) => { await queryClient.invalidateQueries({ queryKey: ['research'] }); navigate(`/research/${report.id}`); },
  });
  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Daily Research" description="Explainable, shareable insights from on-chain data, market flows, and token lifecycle analytics.">
        <div className="flex max-w-full flex-wrap rounded-xl border bg-card/60 p-1 text-[13px]">
          {[['Research Studio', Pencil, '/research'], ['Templates', Layers, '/research#share'], ['My Briefs', FileText, '/research#library'], ['Saved', Bookmark, localStorage.getItem('saved-report') ? `/research/${localStorage.getItem('saved-report')}` : '/research']].map(([label, Icon, to], index) => {
            const Glyph = Icon as typeof Pencil;
            return <Link key={label as string} to={to as string} className={cn('flex h-9 items-center gap-2 rounded-lg px-2.5 whitespace-nowrap transition-colors sm:px-4', index === 0 ? 'bg-primary font-semibold text-primary-foreground' : 'text-foreground/85 hover:bg-accent hover:text-foreground')}><Glyph className="size-4" />{label as string}</Link>;
          })}
        </div>
      </PageHeader>
      {error && <Empty>{(error as Error).message}</Empty>}
      {isLoading && <Empty className="h-[300px]">Loading the daily report…</Empty>}
      {data && !data.report && <Empty className="h-[300px]">The first report is written right after the first snapshot.</Empty>}
      {data?.report && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-[minmax(0,1fr)_410px]">
          <Article report={data.report} />
          <div className="flex min-w-0 flex-col gap-3">
            <ShareExport report={data.report} onRegenerate={() => regenerate.mutate()} regenerating={regenerate.isPending} />
            <Library items={data.library} current={data.report.id} />
          </div>
          <Attribution asOf={data.report.asOf} />
        </div>
      )}
    </div>
  );
}
