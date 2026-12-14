import type { ReactNode } from 'react';
import { solscanToken } from '@shared/links';
import { Link } from 'react-router';
import { ArrowRight, ArrowUpRight, CheckCircle2, ChevronDown, Clock3, GitFork, Network, Sparkles, Star, TrendingDown } from 'lucide-react';
import type { Autopsy, PoolActivity } from '@shared/types';
import { EvidenceTag, Finding, InfoTip, Marked, SourceTag, StateBadge, stateColor } from '@/components/common';
import { Button } from '@/components/ui/button';
import { dateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

/** A numbered section heading: the page reads move → evidence → state now → context. */
export function SectionLabel({ step, title, hint, id }: { step: string; title: string; hint?: string; id?: string }) {
  return (
    <div id={id} className="flex scroll-mt-16 items-baseline gap-2.5 px-1 pt-2">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-primary/50 bg-primary/10 text-[12px] font-bold text-primary">{step}</span>
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {hint && <span className="text-[12px] text-muted-foreground">{hint}</span>}
    </div>
  );
}

export const outcomeLabel = { held: 'Held at the next snapshot', reverted: 'Went back at the next snapshot', onward: 'Moved on at the next snapshot', pending: 'Waiting for the next snapshot' } as const;
/** A pool comparison changes how to read the move only when a share shifted or every pool faded. */
export const poolsMatter = (activity: PoolActivity) => ['moved_out', 'moved_in', 'faded'].includes(activity.verdict);

/** One evidence line in the verdict: a label, the API sentence and where to check it. */
function Evidence({ icon: Icon, label, text, to, tone, source }: { icon: typeof Network; label: string; text?: string | null; to: string; tone?: 'flag'; source?: ReactNode }) {
  if (!text) return null;
  return (
    <Link to={to} className={cn('group grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2 rounded-lg border bg-background/45 px-3 py-2 hover:border-primary/50', tone === 'flag' && 'border-[#f5c84c]/45')}>
      <Icon className={cn('mt-0.5 size-4', tone === 'flag' ? 'text-[#f5c84c]' : 'text-primary')} />
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-1 text-[11px] font-semibold tracking-[.06em] text-muted-foreground uppercase">{label}{source && <span className="tracking-normal normal-case">{source}</span>}<ArrowRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" /></span>
        <span className="mt-0.5 block text-[12.5px] leading-snug text-foreground/90"><Marked text={text} /></span>
      </span>
    </Link>
  );
}

/**
 * Token Autopsy's first block, in one of two readings. With a recorded move: what changed → why (the rule and its
 * metric) → what the next snapshot showed. Without one: the state since the first reading → why (its signals) →
 * how long it has held. The headline is the story's first line; every sentence comes from the API, the block only
 * arranges them. Durability level and its Settled rule live once, in the State Durability card below.
 */
export function MoveVerdict({ data, onShare }: { data: Autopsy; onShare: () => void }) {
  const { lastMove, token, durability, structure, poolActivity, goldenHistory, story } = data;
  const symbol = `$${token.symbol.toUpperCase()}`;
  const check = durability.move?.check ?? 'pending';
  const [rule, ...others] = story.compare;
  const ruled = rule?.rule ? rule : null;
  const [headline, reserve] = story.text;
  const { sources } = data;
  const sample = sources.trades ? `${sources.trades.complete ? 'all ' : ''}${sources.trades.count} trades, ${dateTime(sources.trades.from)}–${dateTime(sources.trades.to).split(', ')[1]} UTC` : undefined;
  // With a move, the reserve line leads only when the reserve is the rule's metric; who traded only when the server
  // marks it material; pools only when a share shifted or every pool faded. Without a move, state and reserve lead.
  const showReserve = !lastMove || ruled?.label === 'Pool reserve';
  const pools = poolsMatter(poolActivity) && !poolActivity.window.archived;
  const further = ([
    ['#trading-structure', 'Trading Structure', !!lastMove && !structure.material],
    ['#pool-migration', 'Pool Migration', !pools],
    ['#status-timeline', 'Reserve over time', !showReserve],
  ] as const).filter(([, , shown]) => shown);
  const row = (entry: typeof story.compare[number], strong = false) => (
    <tr key={entry.label} className={cn('border-t border-border/40', strong && 'text-[13px]')}>
      <td className={cn('py-1', strong ? 'font-semibold' : 'text-foreground/85')}>{entry.label}</td>
      <td className="py-1 text-right text-muted-foreground num">{entry.before ?? '—'}</td>
      <td className="py-1 text-right font-semibold num">{entry.at ?? '—'}</td>
      <td className={cn('py-1 text-right num', entry.now !== entry.at && 'text-primary')}>{entry.now}</td>
    </tr>
  );
  return (
    <section id="move-verdict" aria-labelledby="move-verdict-title" className="panel-glow signal-enter grid scroll-mt-16 gap-4 border-primary/40 px-5 py-4 min-[1100px]:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <h2 id="move-verdict-title" className="flex flex-wrap items-center gap-2 text-[24px] leading-tight font-bold">
          <span>{symbol}</span>
          {lastMove
            ? <><StateBadge state={lastMove.from} icon className="text-[14px]" /><ArrowRight className="size-5 text-muted-foreground" /><StateBadge state={lastMove.to} icon className="text-[14px]" /></>
            : <StateBadge state={token.state} icon className="text-[14px]" />}
        </h2>
        {/* The key finding in one sentence: how long the state has held, since the move or since the first reading. */}
        {headline && <p className="mt-2 text-[17px] leading-snug font-semibold text-foreground"><Marked text={headline} /></p>}
        {lastMove && <p className="mt-1 flex items-start gap-1.5 text-[12px] text-muted-foreground"><Clock3 className="mt-0.5 size-3.5 shrink-0" /><span>{data.event?.text[0] ? <Marked text={data.event.text[0]} /> : <>Move recorded {dateTime(lastMove.at)} UTC</>}</span></p>}
        <Finding kind="change" label={<>{lastMove ? 'Why the rule fired' : `Why ${token.state}`} <EvidenceTag sources={sources} of="rule" moveAt={lastMove?.at} className="ml-1 tracking-normal normal-case" /></>} className="mt-3">
          <Marked text={lastMove?.reason || token.reason || token.why} />
          <Link to="#token-evidence" className="mt-1.5 flex w-fit items-center gap-1 text-[11.5px] font-medium text-primary hover:underline">{lastMove ? 'Signals behind the state' : 'Signals that fired'} <ArrowRight className="size-3" /></Link>
        </Finding>
        {lastMove && rule && (
          <div className="mt-3">
            <table className="w-full text-[12px]">
              <thead><tr className="text-[10.5px] text-muted-foreground">
                <th className="text-left font-normal">{ruled ? 'Metric of the rule' : 'Metric'}</th><th className="text-right font-normal">Before</th>
                <th className="text-right font-normal" style={{ color: stateColor[lastMove.to] }}>At move</th><th className="text-right font-normal">Now</th>
              </tr></thead>
              <tbody>{row(rule, !!ruled)}</tbody>
            </table>
            {ruled?.base && <p className="mt-1 text-[11.5px] text-muted-foreground">Rule base: {ruled.base.label} <b className="text-foreground num">{ruled.base.value}</b>{ruled.base.change ? <>, at the move <b className="text-foreground num">{ruled.base.change}</b> from it</> : null}</p>}
            <details className="group mt-1.5">
              <summary className="flex cursor-pointer list-none items-center gap-1 text-[11.5px] text-muted-foreground hover:text-foreground"><ChevronDown className="size-3.5 transition-transform group-open:rotate-180" /> {others.length} other metrics</summary>
              <table className="mt-1 w-full text-[12px]"><tbody>{others.map((entry) => row(entry))}</tbody></table>
            </details>
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-2.5">
        {/* The outcome of a recorded move; without a move the headline already says how long the state has held. */}
        {lastMove && (
          <Link to="#state-durability" className={cn('group rounded-xl border px-4 py-3 hover:border-primary/50', check === 'held' ? 'border-alive/45 bg-alive/[0.06]' : check === 'reverted' ? 'border-zombie/45 bg-zombie/[0.06]' : 'bg-background/50')}>
            <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[.08em] text-muted-foreground uppercase"><CheckCircle2 className="size-4 text-primary" /> What the next snapshot showed<ArrowRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" /></p>
            <p className="mt-1 text-[18px] font-bold">{outcomeLabel[check]}</p>
            {/* When it was read again, any later move and the move type's base rate: three readings, each with its own time. */}
            {durability.outcome.length > 0 && <div className="mt-1.5 grid gap-1 text-[12px] leading-snug text-foreground/85">{durability.outcome.map((line) => <p key={line}><Marked text={line} /></p>)}</div>}
          </Link>
        )}
        {/* Why come back: when the next reading is due, and the rule metric that would have to cross to change the state. */}
        {data.revisit && data.revisit.text.length > 0 && (
          <div className="rounded-xl border border-dashed px-4 py-2.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[.08em] text-muted-foreground uppercase"><Clock3 className="size-3.5 text-primary" /> Next reading</p>
            <div className="mt-1 grid gap-0.5 text-[12px] leading-snug text-foreground/85">{data.revisit.text.map((line) => <p key={line}><Marked text={line} /></p>)}</div>
          </div>
        )}
        {/* Only evidence that changes how to read the move or state stays here; the rest is one click below. */}
        {/* Readings that change how to read the move, in order: trading moved to another pool, who traded, the reserve. */}
        {pools && <Evidence icon={GitFork} label="Which pool" text={poolActivity.brief ?? poolActivity.text[0]} to="#pool-migration" tone="flag"
          source={<EvidenceTag sources={sources} of="pools" detail={poolActivity.window.hours != null ? `${poolActivity.window.hours}h each side` : undefined} />} />}
        <Evidence icon={Network} label={!lastMove ? 'Trading evidence' : structure.materialSource === 'snapshot' ? 'Trading at the move' : 'Who traded'}
          text={lastMove ? structure.material : structure.brief ?? structure.lead} to="#trading-structure"
          source={lastMove && structure.materialSource === 'snapshot' ? <SourceTag kind="snapshot" at={sources.snapshotAt} />
            : <EvidenceTag sources={sources} of="trades" detail={sample} />} />
        {showReserve && <Evidence icon={TrendingDown} label="Reserve since" text={reserve} to="#status-timeline" source={<SourceTag kind="snapshot" at={sources.snapshotAt} />} />}
        {further.length > 0 && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-[11.5px] text-muted-foreground">
            More evidence below:
            {further.map(([hash, label]) => <Link key={hash} to={hash} className="font-medium text-primary hover:underline">{label}</Link>)}
          </p>
        )}
        {goldenHistory.text[1] && data.watch?.grade && <Evidence icon={Star} label="Golden checks" text={goldenHistory.text[1]} to="#watch-grade" />}
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
          <Button size="sm" onClick={onShare}><Sparkles /> Share this finding</Button>
          {solscanToken(token.mint) && <Button size="sm" variant="outline" asChild><a href={solscanToken(token.mint)!} target="_blank" rel="noreferrer">Token on Solscan <ArrowUpRight /></a></Button>}
          <InfoTip>{lastMove ? 'The move and its reason are stored with the snapshot.' : 'The state and its reason are stored with the snapshot.'} Trading and pools are read now from CoinGecko trades and hourly candles; neither feeds the state rules. Dates, windows and Solscan links are in the sections below.</InfoTip>
        </div>
      </div>
    </section>
  );
}
