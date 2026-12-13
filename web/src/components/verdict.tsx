import { Link } from 'react-router';
import { ArrowRight, CheckCircle2, Clock3, GitFork, Hourglass, Network, Star } from 'lucide-react';
import type { Autopsy, PoolActivity } from '@shared/types';
import { Finding, InfoTip, Marked, StateBadge, stateColor } from '@/components/common';
import { DurabilityChip } from '@/components/durability';
import { count, dateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

/** A numbered section heading: the page reads move → evidence → context. */
export function SectionLabel({ step, title, hint, id }: { step: string; title: string; hint?: string; id?: string }) {
  return (
    <div id={id} className="flex scroll-mt-16 items-baseline gap-2.5 px-1 pt-2">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-primary/50 bg-primary/10 text-[12px] font-bold text-primary">{step}</span>
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {hint && <span className="text-[12px] text-muted-foreground">{hint}</span>}
    </div>
  );
}

const outcome = { held: 'Held at the next snapshot', reverted: 'Went back at the next snapshot', onward: 'Moved on at the next snapshot', pending: 'Waiting for the next snapshot' } as const;
const poolShifted = (activity: PoolActivity) => activity.verdict === 'moved_out' || activity.verdict === 'moved_in';

/** One evidence line in the verdict: a label, the API sentence and where to check it. */
function Evidence({ icon: Icon, label, text, to, tone }: { icon: typeof Network; label: string; text?: string; to: string; tone?: 'flag' }) {
  if (!text) return null;
  return (
    <Link to={to} className={cn('group grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2 rounded-lg border bg-background/45 px-3 py-2 hover:border-primary/50', tone === 'flag' && 'border-[#f5c84c]/45')}>
      <Icon className={cn('mt-0.5 size-4', tone === 'flag' ? 'text-[#f5c84c]' : 'text-primary')} />
      <span className="min-w-0">
        <span className="flex items-center gap-1 text-[11px] font-semibold tracking-[.06em] text-muted-foreground uppercase">{label}<ArrowRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" /></span>
        <span className="mt-0.5 block text-[12.5px] leading-snug text-foreground/90"><Marked text={text} /></span>
      </span>
    </Link>
  );
}

/**
 * Token Autopsy's first block: the move, why it was recorded, and what became of it, with the evidence lines under it.
 * Every sentence comes from the API; the block only arranges them.
 */
export function MoveVerdict({ data }: { data: Autopsy }) {
  const { lastMove, token, durability, structure, poolActivity, goldenHistory, margins, story } = data;
  const symbol = `$${token.symbol.toUpperCase()}`;
  const check = durability.move?.check;
  const shifted = poolShifted(poolActivity);
  const goldenChange = goldenHistory.text[1];
  return (
    <section id="move-verdict" aria-labelledby="move-verdict-title" className="panel-glow signal-enter grid scroll-mt-16 gap-4 border-primary/40 px-5 py-4">
      <div className="grid gap-4 min-[1100px]:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold tracking-[.08em] text-primary uppercase">{lastMove ? 'The move' : 'The state'}</p>
          <h2 id="move-verdict-title" className="mt-1 flex flex-wrap items-center gap-2 text-[24px] leading-tight font-bold">
            <span>{symbol}</span>
            {lastMove
              ? <><StateBadge state={lastMove.from} icon className="text-[14px]" /><ArrowRight className="size-5 text-muted-foreground" /><StateBadge state={lastMove.to} icon className="text-[14px]" /></>
              : <StateBadge state={token.state} icon className="text-[14px]" />}
          </h2>
          {lastMove && <p className="mt-1 flex items-center gap-1.5 text-[12px] text-muted-foreground"><Clock3 className="size-3.5" />{dateTime(lastMove.at)} UTC{story.since ? ` · ${count(story.since.snapshots)} snapshots, ${story.since.hours}h ago` : ''}</p>}
          <Finding kind="change" label={lastMove ? 'Why it was recorded' : `Why ${token.state}`} className="mt-3"><Marked text={lastMove?.reason || token.reason || token.why} /></Finding>
          {story.compare.length > 0 && lastMove && (
            <table className="mt-3 w-full text-[12px]">
              <thead><tr className="text-[10.5px] text-muted-foreground">
                <th className="text-left font-normal">Metric behind the move</th><th className="text-right font-normal">Before</th>
                <th className="text-right font-normal" style={{ color: stateColor[lastMove.to] }}>At move</th><th className="text-right font-normal">Now</th>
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
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-2.5">
          <div className={cn('rounded-xl border px-4 py-3', check === 'held' ? 'border-alive/45 bg-alive/[0.06]' : check === 'reverted' ? 'border-zombie/45 bg-zombie/[0.06]' : 'bg-background/50')}>
            <p className="flex items-center justify-between gap-2 text-[12px] font-semibold tracking-[.08em] text-muted-foreground uppercase">
              <span className="flex items-center gap-1.5"><CheckCircle2 className="size-4 text-primary" /> What became of it</span>
              <DurabilityChip level={durability.level} />
            </p>
            {lastMove && <p className="mt-1.5 text-[16px] font-semibold">{check ? outcome[check] : outcome.pending}</p>}
            <p className="mt-1 text-[12.5px] leading-snug text-foreground/85"><Marked text={durability.text[0]} /></p>
            {durability.text[2] && <p className="mt-1 text-[11.5px] leading-snug text-muted-foreground"><Marked text={durability.text[2]} /></p>}
          </div>
          <Evidence icon={Network} label="Who traded" text={structure.text[0]} to="#trading-structure" />
          <Evidence icon={GitFork} label="Which pool" text={poolActivity.text[0]} to="#pool-migration" tone={shifted ? 'flag' : undefined} />
          <Evidence icon={Hourglass} label="Distance to the next state" text={margins.text[0]} to="#state-margins" />
          {goldenChange && <Evidence icon={Star} label="Golden checks" text={goldenChange} to="#watch-grade" />}
          <p className="flex items-center gap-1 px-1 text-[11px] text-muted-foreground">Each line opens its evidence below, down to the transactions on Solscan.
            <InfoTip>The move and its reason are stored with the snapshot. Who traded, which pool and the distance are read now from CoinGecko pools, trades and hourly candles; none of them feeds the state rules.</InfoTip></p>
        </div>
      </div>
    </section>
  );
}
