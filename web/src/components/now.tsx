import { Link } from 'react-router';
import { Activity, ArrowRight, Search } from 'lucide-react';
import type { ResearchNow } from '@shared/types';
import { Button } from '@/components/ui/button';
import { Finding, Marked, TokenAvatar, stateColor } from '@/components/common';
import { OutcomeBar, OutcomeChip } from '@/components/feed';
import { EvidencePath, findingPath } from '@/components/path';
import { count, time } from '@/lib/format';

const leadLabel: Record<ResearchNow['lead'], string> = {
  outcome: 'What became of the earlier moves',
  top_move: 'The most common move',
  quiet: 'No move in the window',
};

/**
 * Daily Research, the read of the newest snapshot. It answers "what changed on the market, and what became of the
 * earlier moves?" and lists the moves it counts, each opening Token Autopsy; the same moves fill Lifecycle Feed.
 * Every sentence comes from the API (`now.text`); counts and bars place API values.
 */
export function CurrentRead({ now }: { now: ResearchNow }) {
  const { window: w, snapshot, top, evidence, text } = now;
  const [headline, ...support] = text.headline;
  const reread = snapshot.reread.held + snapshot.reread.reverted + snapshot.reread.onward;
  const screener = top ? `/screener?trending=1&movedSince=${encodeURIComponent(w.since)}&movedTo=${top.to}&state=${top.to}` : '/screener?trending=1&changed=1';
  return (
    <section id="current-read" aria-labelledby="current-read-title" className="panel-glow signal-enter grid scroll-mt-16 gap-4 border-primary/40 px-5 py-4">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
        <span className="flex items-center gap-1.5 font-semibold text-primary"><span className="live-dot" aria-hidden="true" />Now · snapshot {time(now.asOf)} UTC</span>
        <span className="text-muted-foreground">Rewritten with every snapshot from the last {w.hours}h of moves</span>
        <span className="ml-auto rounded-md border px-2 py-0.5 text-muted-foreground">{leadLabel[now.lead]}</span>
      </header>
      <div className="grid gap-4 min-[1100px]:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <h2 id="current-read-title" className="text-[21px] leading-snug font-bold"><Marked text={headline} /></h2>
          {support.map((line) => <p key={line} className="mt-1.5 text-[14px] leading-relaxed text-foreground/85"><Marked text={line} /></p>)}
          <div className="mt-3"><OutcomeBar tally={w.tally} /></div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {text.market && <Finding kind="finding" size="sm" label="On the market"><Marked text={text.market} /></Finding>}
            {text.change && <Finding kind="change" size="sm" label={`In the ${time(snapshot.at)} snapshot`}><Marked text={text.change} /></Finding>}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <p className="text-[11px] font-semibold tracking-[.08em] text-muted-foreground uppercase">Moves behind this read</p>
          {evidence.length === 0 && <p className="text-[12.5px] text-muted-foreground">No move to list in this window.</p>}
          <ol className="grid gap-1.5">
            {evidence.map((move) => (
              <li key={`${move.mint}|${move.at}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-lg border bg-background/45 px-2.5 py-2">
                <Link to={findingPath(move.mint, now.snapshotId, move.at, '#move-verdict')} className="flex min-w-0 items-center gap-2 hover:text-primary">
                  <TokenAvatar image={move.image} mint={move.mint} symbol={move.symbol} size={22} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1 text-[12.5px] font-semibold"><span className="truncate">{move.symbol}</span>
                      <span className="size-2 shrink-0 rounded-full" style={{ background: stateColor[move.from] }} /><span className="font-normal text-muted-foreground">{move.from} →</span>
                      <span className="size-2 shrink-0 rounded-full" style={{ background: stateColor[move.to] }} /><span className="font-normal">{move.to}</span>
                    </span>
                    <span className="line-clamp-1 text-[11.5px] text-muted-foreground"><Marked text={move.reason} /></span>
                  </span>
                </Link>
                <OutcomeChip check={move.check} at={move.checkedAt} />
                <EvidencePath mint={move.mint} snapshot={now.snapshotId} move={move.at} className="col-span-2" />
              </li>
            ))}
          </ol>
          <div className="mt-auto flex flex-wrap gap-2 pt-1">
            <Button size="sm" asChild><Link to="/feed"><Activity /> All {count(w.moves)} moves in Lifecycle Feed</Link></Button>
            <Button size="sm" variant="outline" asChild><Link to={screener}><Search /> {top ? `${top.from} → ${top.to} in Screener` : 'Moved tokens in Screener'} <ArrowRight /></Link></Button>
          </div>
          <p className="text-[11px] text-muted-foreground num">This snapshot: {count(snapshot.added)} new · {count(reread)} read again{snapshot.previous ? ` · previous ${time(snapshot.previous)} UTC` : ''}</p>
        </div>
      </div>
    </section>
  );
}
