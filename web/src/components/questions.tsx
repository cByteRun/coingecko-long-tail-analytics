import { ArrowDown, ArrowUpRight, Droplet, GitFork, Telescope, Users } from 'lucide-react';
import type { Autopsy, MoveQuestionKey } from '@shared/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EvidenceTag, Finding, InfoTip, Marked } from '@/components/common';
import { methodology } from '@shared/methodology';
import { cn } from '@/lib/utils';

/** The questions are interface copy; every answer and sentence under them comes from the API (server/lifecycle/questions.ts). */
const ask: Record<MoveQuestionKey, { title: string; icon: typeof Users; to: string }> = {
  activity: { title: 'Did trading fade, or move to another pool?', icon: GitFork, to: 'Pool Migration' },
  participants: { title: 'Fewer traders, or the same traders trading less?', icon: Users, to: 'Trading Structure' },
  reserve: { title: 'Did the reserve change, and was liquidity removed?', icon: Droplet, to: 'Lifecycle Story' },
  next: { title: 'What to check on the next visit?', icon: Telescope, to: 'Distance to the next state' },
};

function go(anchor: string) {
  const target = document.getElementById(anchor);
  if (!target) return;
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (target.tabIndex >= 0) target.focus({ preventScroll: true });
}

/** Token Autopsy: what changed in the token's market around the move, one answer per question. */
export function MoveQuestions({ data }: { data: Autopsy }) {
  const questions = data.questions;
  if (!questions) return null;
  const symbol = `$${data.token.symbol.toUpperCase()}`;
  const sources = { ...data.sources, liquidity: data.liquiditySource };
  return (
    <Card id="move-questions" className="scroll-mt-16">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle>What changed in {symbol}’s market <InfoTip>The state reads the main pool through one rule. These answers read other evidence around the same move: volume of the token’s pools, trader counts in two stored {methodology.questions.windowHours}h windows, the reserve and CoinGecko liquidity events. They explain the move; they do not change the state.</InfoTip></CardTitle>
        <CardDescription>Four questions to the move, each answered with its metric, window and source.</CardDescription>
      </CardHeader>
      <CardContent className="mt-2 grid gap-3">
        {questions.lead && <Finding kind="finding" size="sm" label="Most telling change"><Marked text={questions.lead.text} /></Finding>}
        <div className="grid gap-3 md:grid-cols-2">
          {questions.rows.map((row, index) => {
            const { title, icon: Icon, to } = ask[row.key];
            const [first, ...rest] = row.text;
            return (
              <section key={row.key} aria-labelledby={`ask-${row.key}`} className={cn('flex flex-col gap-2 rounded-lg border px-3.5 py-3', row.kind === 'caveat' ? 'border-dashed bg-background/30' : 'bg-background/50')}>
                <p id={`ask-${row.key}`} className="flex items-start gap-2 text-[12.5px] font-semibold text-muted-foreground">
                  <span className="mt-[1px] flex size-5 shrink-0 items-center justify-center rounded-full border border-primary/40 text-[11px] text-primary">{index + 1}</span>
                  <Icon aria-hidden="true" className="mt-[2px] size-4 shrink-0 text-primary" />{title}
                </p>
                <p className={cn('text-[15px] leading-snug font-semibold', row.kind === 'caveat' ? 'text-foreground/70' : 'text-foreground')}>{row.answer}</p>
                {first && <p className="text-[12.5px] leading-relaxed text-foreground/85"><Marked text={first} /></p>}
                {rest.map((line) => <p key={line} className="text-[12px] leading-relaxed text-muted-foreground"><Marked text={line} /></p>)}
                <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11.5px]">
                  <EvidenceTag sources={sources} of={row.evidence} />
                  <button type="button" onClick={() => go(row.anchor)} className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><ArrowDown className="size-3" />{to}</button>
                  {row.links.map((link) => <a key={link.url} href={link.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">{link.label} <ArrowUpRight className="size-3" /></a>)}
                </div>
              </section>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
