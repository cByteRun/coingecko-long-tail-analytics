import { LoadingPanel } from '@/components/loading';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Activity, ArrowRight, Copy, BarChart3, Bookmark, Droplet, FileText, Layers, RefreshCw, Share2, Skull, Star, Users } from 'lucide-react';
import { Bar, ComposedChart, Line, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import type { ResearchReport, ResearchSummary, ResearchUpdate, State } from '@shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ResearchFindingShare, ShareDialog } from './ShareDialog';
import { screenQuestion, Attribution, Emphasis, Empty, Finding, PageHeader, StateBadge, TokenAvatar, Marked } from '@/components/common';
import { useResearch } from '@/lib/api';
import { methodology } from '@shared/methodology';
import { ago, count, dateTime, day, pct, pp, signedPct, usd, researchBrief, researchThread } from '@/lib/format';
import { cn } from '@/lib/utils';
import { WatchTable } from '@/components/watch';
import { CurrentRead } from '@/components/now';
import { LaunchpadLadder } from '@/components/launchpad-ladder';

const value = (kpi: ResearchReport['kpis'][number]) => (kpi.format === 'usd' ? usd(kpi.value, 2) : kpi.format === 'pct' ? pct(kpi.value) : count(kpi.value));
const change = (kpi: ResearchReport['kpis'][number]) => (kpi.change == null ? '—' : kpi.changeFormat === 'pp' ? pp(kpi.change) : signedPct(kpi.change));

function Title({ report, className }: { report: ResearchSummary; className?: string }) {
  return <h2 className={className}><Emphasis text={report.title} highlight={report.highlight} /></h2>;
}

function Article({ report, onShare }: { report: ResearchReport; onShare: () => void }) {
  const zombieEvidence = report.evidence.find((item) => item.label === 'Zombie share:');
  const icons = [Droplet, BarChart3, Users, Layers, RefreshCw];
  return (
    <Card id="edition-evidence" className="min-w-0 scroll-mt-20 border-primary/25 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
          <FileText className="size-4 text-primary" /> Research brief <span>· published {dateTime(report.asOf)} UTC</span>
        </p>
        <Button size="sm" onClick={onShare}><Share2 /> Share edition</Button>
      </div>
      <EditionFreshness report={report} />
      <Title report={report} className="mt-2 text-2xl leading-tight font-bold tracking-tight sm:text-[30px]" />
      <section className="mt-4" aria-label="Edition evidence">
        <h3 className="text-sm font-semibold">Evidence at publication</h3>
        <dl className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {report.kpis.map((kpi, index) => {
            const Icon = icons[index] ?? BarChart3;
            return <div key={kpi.label} className="min-w-0 rounded-lg border bg-background/55 p-3">
              <dt className="flex items-start gap-1.5 text-xs text-muted-foreground"><Icon className="size-3.5 shrink-0 text-primary" />{kpi.label}</dt>
              <dd className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <strong className="text-lg num">{value(kpi)}</strong>
                {kpi.change != null && <span title="Compared with the prior-day snapshot" className={cn('rounded border px-1.5 py-0.5 text-[11px] num', kpi.change >= 0 ? 'text-alive' : 'text-zombie')}>{change(kpi)}</span>}
              </dd>
            </div>;
          })}
        </dl>
      </section>
      <div id="edition-trend" className="mt-3 scroll-mt-20 rounded-lg border bg-background/40 p-3">
        <div className="flex min-w-0 flex-col">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><p className="text-[14px] font-semibold">Trending Liquidity &amp; Volume (7D)</p>
            <span className="flex flex-wrap items-center gap-3 text-[11.5px] text-foreground/85"><span className="flex items-center gap-1"><span className="size-2 rounded-full bg-primary" />Liquidity</span><span className="flex items-center gap-1"><span className="size-2 rounded-full bg-dormant" />Volume 24h</span>
              {report.series.length > 1 && report.series[0].reserve > 0 && report.series[0].volume > 0 &&
                <ResearchFindingShare reportId={report.id} topic="trend" label="Share liquidity trend" />}
            </span></div>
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
      <section aria-label="Snapshot findings" className="mt-3">
        <ul className="grid gap-2 sm:grid-cols-3">
          {zombieEvidence && <li id="edition-zombie-share" className="scroll-mt-20 rounded-lg border bg-background/55 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <b className="text-xs text-primary">Zombie share</b>
              {report.snapshotId != null && <ResearchFindingShare reportId={report.id} topic="zombie" label="Share Zombie share" />}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-foreground/85"><Marked text={zombieEvidence.text} /></p>
          </li>}
          {report.evidence.filter((item) => item.label !== 'Liquidity:' && item !== zombieEvidence).map((item) => (
            <li key={item.label} className="rounded-lg border bg-background/55 p-3">
              <b className="block text-xs text-primary">{item.label.replace(/:$/, '')}</b>
              <p className="mt-1 text-xs leading-relaxed text-foreground/85"><Marked text={item.text} /></p>
            </li>
          ))}
        </ul>
        {(report.whyItMatters || report.read?.position) && (
          <div className="mt-2 grid gap-2 md:grid-cols-2">
            {report.whyItMatters && <Finding size="sm" label="Why it matters"><Marked text={report.whyItMatters} /></Finding>}
            {report.read?.position && <Finding size="sm" kind={report.read.positionKind} label="Position vs. reserve"><Marked text={report.read.position} /></Finding>}
          </div>
        )}
      </section>
      {report.update && <LiveUpdate update={report.update} />}
    </Card>
  );
}

function TokensToWatch({ report }: { report: ResearchReport }) {
  return (
      <Card id="tokens-to-watch" className="min-w-0 scroll-mt-20 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-[19px] font-semibold"><Layers className="size-5 text-primary" /> Tokens to watch</h3>
          <div className="flex flex-wrap gap-2">
            {report.snapshotId != null && <Button variant="outline" size="sm" asChild>
              <Link to={'/screener?' + new URLSearchParams({ snapshot: String(report.snapshotId), trending: 'watch', sort: 'grade' })}>All matches at publication <ArrowRight /></Link>
            </Button>}
            <Button variant="outline" size="sm" asChild><Link to="/screener?trending=watch&sort=grade">Latest snapshot <ArrowRight /></Link></Button>
            <Button variant="outline" size="sm" asChild><Link to="/watchlist"><Star /> Saved by you</Link></Button>
          </div>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">At publication · {dateTime(report.asOf)} UTC</p>
        {report.watchCoverage?.text && <p className="mt-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-[13px] leading-relaxed"><Marked text={report.watchCoverage.text} /></p>}
        {report.watch.length === 0 ? <Empty className="mt-2">No Reviving or clean Alive tokens in this snapshot.</Empty> : <WatchTable watch={report.watch} now={report.update?.snapshots ? report.update.watch : null} snapshotId={report.snapshotId ?? undefined} />}
      </Card>
  );
}

function UpdateSpotlight({ token }: { token: NonNullable<ResearchUpdate['spotlight']> }) {
  const autopsy = `/autopsy/${token.mint}`;
  return (
    <div className="mt-3 grid gap-3 rounded-lg border border-primary/25 bg-background/65 p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <p className="text-xs font-medium text-primary">Token in focus</p>
        <Link to={autopsy} className="mt-1.5 flex items-center gap-2 hover:text-primary">
          <TokenAvatar image={token.image} mint={token.mint} symbol={token.symbol} size={30} />
          <span className="min-w-0"><strong className="block truncate text-sm">{token.symbol}</strong><span className="block truncate text-xs text-muted-foreground">{token.name}</span></span>
        </Link>
        <div aria-label="Publication state to latest state" className="mt-2 flex flex-wrap items-center gap-1.5">
          <StateBadge state={token.before} /><ArrowRight className="size-3.5 text-muted-foreground" /><StateBadge state={token.now} />
        </div>
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold">Why this state now</p>
        <p className="mt-1 text-xs leading-relaxed text-foreground/85"><Marked text={token.reason} /></p>
        <Link to={`${autopsy}#token-evidence`} className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">Inspect signals <ArrowRight className="size-3" /></Link>
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold">{usd(token.reference.usd)} reference position</p>
        {token.reference.share == null ? <p className="mt-1 text-xs text-muted-foreground">Main pool reserve unavailable.</p> : (
          <>
            <p className="mt-0.5 flex flex-wrap items-baseline gap-1.5 text-xs text-muted-foreground"><strong className="text-base num text-foreground">{pct(token.reference.share)}</strong> of reserve <span className="rounded border px-1">Exit {token.reference.level}</span></p>
            <p className="text-[11px] text-muted-foreground">{usd(token.reserveUsd)} main pool reserve · Estimate by reserve.</p>
          </>
        )}
        <Link to={`${autopsy}#exit-capacity`} className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">Compare with holder position <ArrowRight className="size-3" /></Link>
      </div>
    </div>
  );
}

/** What changed after publication. The report above stays as published; this panel follows the newest snapshot. */
/**
 * An edition is fixed at its snapshot and a new one is written every `reportEditionHours`, while the app shell reads
 * the newest snapshot. This line says which is which, so an edition older than the shell's snapshot reads as intended.
 */
function EditionFreshness({ report }: { report: ResearchReport }) {
  const latest = report.update?.asOf;
  const later = report.update?.snapshots ?? 0;
  const next = Date.parse(report.asOf) + methodology.reportEditionHours * 3600000;
  const current = !latest || later === 0;
  const newer = report.update?.newer;
  return (
    <div className={cn('mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-1.5 text-[12px]', current ? 'border-alive/35 bg-alive/[0.05]' : 'border-ring/40 bg-ring/5')}>
      <span className="flex items-center gap-1.5 font-semibold"><span className={cn('size-2 rounded-full', current ? 'bg-alive' : 'bg-ring')} />{current ? 'Edition of the latest snapshot' : 'Published edition'}</span>
      {latest && !current && <span className="text-foreground/85 num">Latest snapshot {dateTime(latest)} UTC, {count(later)} {later === 1 ? 'snapshot' : 'snapshots'} after this edition</span>}
      {newer
        ? <Link to={`/research/${newer.id}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline num">Newer edition {dateTime(newer.asOf)} UTC <ArrowRight className="size-3" /></Link>
        : <span className="text-muted-foreground num">A new edition is written every {methodology.reportEditionHours}h; the next from {dateTime(next)} UTC</span>}
      {!current && <a href="#live-update" className="ml-auto inline-flex items-center gap-1 font-medium text-primary hover:underline">Since publication <ArrowRight className="size-3" /></a>}
    </div>
  );
}

function LiveUpdate({ update }: { update: ResearchUpdate }) {
  const moves: { label: string; tone: string; tokens: (ResearchUpdate['entered'][number] & { now?: State })[] }[] = [
    { label: 'New in the Zombie view', tokens: update.entered, tone: 'text-zombie' },
    { label: 'Previously Zombie', tokens: update.left, tone: 'text-reviving' },
  ];
  const stability = update.watchStability;
  return (
    <section className="mt-4 rounded-xl border border-ring/40 bg-ring/5 p-3.5" aria-labelledby="live-update">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 id="live-update" className="flex items-center gap-1.5 text-sm font-semibold"><RefreshCw className="size-4 text-ring" /> Since publication</h3>
        {update.snapshots > 0 && <p className="text-xs text-muted-foreground">{count(update.snapshots)} newer snapshots · {dateTime(update.asOf)} UTC ({ago(update.asOf)})</p>}
      </div>
      {update.snapshots > 0 ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border bg-background/55 p-2.5">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Skull className="size-3.5 text-zombie" /> Trending Zombie count</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div><p className="text-[10px] text-muted-foreground">Published</p><p className="text-sm font-semibold num">{count(update.zombies.before)} <small className="font-normal text-muted-foreground">of {count(update.zombies.beforeN)}</small></p></div>
              <div><p className="text-[10px] text-muted-foreground">Latest</p><p className="text-sm font-semibold num text-zombie">{count(update.zombies.after)} <small className="font-normal text-muted-foreground">of {count(update.zombies.afterN)}</small></p></div>
            </div>
          </div>
          {moves.map(({ label, tokens, tone }) => (
            <div key={label} className="rounded-lg border bg-background/55 p-2.5">
              <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">{label}<b className={cn('text-sm num', tone)}>{count(tokens.length)}</b></p>
              {tokens.length > 0 && (
                <ul className="mt-1.5 grid gap-2 sm:max-h-40 sm:overflow-y-auto scrollbar-thin">
                  {tokens.map((token) => {
                    const symbol = token.symbol || token.mint.slice(0, 6);
                    const name = token.name?.toLowerCase() !== symbol.toLowerCase() ? token.name : undefined;
                    const { now } = token;
                    const description = [symbol, name, now].filter(Boolean).join(' · ');
                    return <li key={token.mint} className="min-w-0">
                      <Link to={`/autopsy/${token.mint}`} title={description} aria-label={description}
                        className="flex min-w-0 items-center gap-1.5 rounded-md border border-transparent bg-card/60 px-1.5 py-1 hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-primary">
                        <TokenAvatar image={token.image} mint={token.mint} symbol={symbol} size={22} className="shrink-0" />
                        <span className="min-w-0 flex-1 leading-tight">
                          <strong className="block truncate text-xs">{symbol}</strong>
                          {name && <span className="block truncate text-[10px] text-muted-foreground">{name}</span>}
                        </span>
                        {now && <StateBadge state={now} className="shrink-0 px-1 text-[10px]" />}
                      </Link>
                    </li>;
                  })}
                </ul>
              )}
            </div>
          ))}
          {stability && <div className="rounded-lg border bg-background/55 p-2.5">
            <p className="text-xs text-muted-foreground">Watchlist kept its state</p>
            <p className="mt-1 text-base font-semibold num">{stability.observed ? `${count(stability.kept)} of ${count(stability.observed)}` : '—'}</p>
            <p className="text-[11px] text-muted-foreground">{stability.observed ? 'Among tokens read again' : 'No watchlist tokens read again'}</p>
          </div>}
        </div>
      ) : update.text[0] && <p className="mt-2 text-xs text-muted-foreground"><Marked text={update.text[0]} /></p>}
      {update.spotlight && <UpdateSpotlight token={update.spotlight} />}
      {update.newer && <Link to={`/research/${update.newer.id}`} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">Open newer edition <ArrowRight className="size-3" /></Link>}
    </section>
  );
}

function Library({ items, current }: { items: ResearchSummary[]; current: string }) {
  return (
    <Card id="library" className="scroll-mt-16">
      <CardHeader><CardTitle className="text-[18px]"><Layers className="size-5 text-primary" /> Research Library</CardTitle><Link to="/research" className="text-[12.5px] text-primary underline underline-offset-2">Latest →</Link></CardHeader>
      <p className="px-4 text-[12.5px] text-foreground/80">Published editions. A new one is written every {methodology.reportEditionHours}h of snapshots; each stays as published.</p>
      <CardContent className="mt-2 flex flex-col divide-y divide-border/60">
        {items.map((item, index) => (
          <Link key={item.id} to={`/research/${item.id}`} className={cn('grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 py-2.5 text-[13px] hover:text-primary sm:flex sm:items-center', item.id === current && 'text-primary')}>
            <FileText className="size-5 shrink-0" />
            <span className="min-w-0 flex-1 font-medium sm:truncate"><Marked text={item.title} /></span>
            <span className="col-start-2 flex flex-wrap items-center gap-2">
              <span className={cn('rounded px-1.5 py-0.5 text-[11px]', index === 0 ? 'bg-alive/20 text-alive' : 'bg-secondary')}>{index === 0 ? 'Latest' : 'Published'}</span>
              <span className="text-[12px] text-foreground/80 sm:w-[104px] sm:text-right">{dateTime(item.asOf)}</span>
            </span>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

export function Research() {
  const { id } = useParams();
  const [shareOpen, setShareOpen] = useState(false);
  const [threadCopied, setThreadCopied] = useState(false);
  const [briefCopied, setBriefCopied] = useState(false);
  const { data, error, isLoading } = useResearch(id);
  return (
    <div className="flex flex-col gap-3">
      <PageHeader question={screenQuestion.research} art={{ from: 'Snapshots', to: 'Edition' }} title="Daily Research" description="A dated onchain research edition written by rules from the snapshot: the finding, its evidence and launchpad survival, ready to post as an X thread or a research brief."
        jump={data?.report ? { to: '#library', label: 'Browse past briefs' } : undefined}>
        <Button variant="outline" asChild><Link to="/feed"><Activity /> Lifecycle Feed</Link></Button>
        <Button variant="outline" asChild><Link to="/saved"><Bookmark /> Saved drafts</Link></Button>
        <Button variant="outline" disabled={!data?.report?.thread?.length} onClick={async () => {
          if (!data?.report) return;
          await navigator.clipboard.writeText(researchThread(data.report, new URL(`/api/share/research/${data.report.id}`, location.origin).href));
          setThreadCopied(true); setTimeout(() => setThreadCopied(false), 1500);
        }}><Copy /> {threadCopied ? 'Thread copied' : 'Copy X thread'}</Button>
        <Button variant="outline" disabled={!data?.report} onClick={async () => {
          if (!data?.report) return;
          await navigator.clipboard.writeText(researchBrief(data.report, new URL(`/research/${data.report.id}`, location.origin).href));
          setBriefCopied(true); setTimeout(() => setBriefCopied(false), 1500);
        }}><FileText /> {briefCopied ? 'Brief copied' : 'Copy research brief'}</Button>
      </PageHeader>
      {error && <Empty>{(error as Error).message}</Empty>}
      {isLoading && <LoadingPanel title="Loading Daily Research…" detail="Reading the saved brief, snapshot evidence and report library." />}
      {data && !data.report && <Empty className="h-[300px]">The first report is written right after the first snapshot.</Empty>}
      {data?.report && (
        <div className="grid min-w-0 gap-3">
          <Article report={data.report} onShare={() => setShareOpen(true)} />
          <LaunchpadLadder report={data.report} />
          <TokensToWatch report={data.report} />
          <Library items={data.library} current={data.report.id} />
          <Attribution asOf={data.report.asOf} />
          <ShareDialog key={data.report.id} open={shareOpen} onOpenChange={setShareOpen} reportId={data.report.id} />
        </div>
      )}
      {!id && data?.now && <CurrentRead now={data.now} />}
      {!id && <div className="flex flex-wrap gap-2">
        <Button variant="outline" asChild><Link to="/pulse#liquidity-map"><Droplet /> Live liquidity map</Link></Button>
        <Button variant="outline" asChild><Link to="/pulse#liquidity-track">Earlier flow outcomes</Link></Button>
      </div>}
    </div>
  );
}
