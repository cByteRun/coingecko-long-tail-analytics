import { Link } from 'react-router';
import { Check, Leaf, Sparkles, TrendingUp, X } from 'lucide-react';
import type { ResearchReport, State, WatchGrade } from '@shared/types';
import { methodology } from '@shared/methodology';
import { Marked, StateBadge, TokenAvatar } from '@/components/common';
import { count, signedPct, usd } from '@/lib/format';
import { cn } from '@/lib/utils';

type Row = ResearchReport['watch'][number];

/** Grade marks: Golden meets every condition of `methodology.watch`, Revival is Reviving, Clean is Alive with few signals. */
const grades: Record<WatchGrade, { icon: typeof Check; tone: string; ring: string; definition: string }> = {
  Golden: {
    icon: Sparkles, tone: 'border-[#f5c84c]/55 bg-[#f5c84c]/12 text-[#f5c84c]', ring: 'ring-[#f5c84c]',
    definition: `${methodology.watch.goldenScore} Zombie signals, a ${usd(methodology.positionProbeUsd)} position at Exit High, ${count(methodology.watch.goldenWallets)}+ wallets in 24h and at least as many buyers as sellers`,
  },
  Revival: {
    icon: TrendingUp, tone: 'border-reviving/45 bg-reviving/10 text-reviving', ring: 'ring-reviving',
    definition: `Reviving: the 6h volume rate is above ${methodology.revivalRate}× the earlier 18h`,
  },
  Clean: {
    icon: Leaf, tone: 'border-alive/40 bg-alive/10 text-alive', ring: 'ring-alive/70',
    definition: `Alive with at most ${methodology.watchScore} Zombie signal, short of at least one Golden condition`,
  },
};

export function GradeChip({ grade, className }: { grade: WatchGrade; className?: string }) {
  const { icon: Icon, tone } = grades[grade];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md border px-1.5 py-[1px] text-[11px] font-semibold leading-4 whitespace-nowrap', tone, className)}>
      <Icon className="size-3" />{grade}
    </span>
  );
}

/** Token avatar with the grade drawn as a ring and a corner mark. */
function GradedAvatar({ row }: { row: Row }) {
  const grade = row.lens?.grade;
  const mark = grade ? grades[grade] : null;
  return (
    <span className="relative shrink-0">
      <TokenAvatar image={row.image} mint={row.mint} symbol={row.symbol} size={38} className={cn(mark && 'ring-2', mark?.ring)} />
      {mark && (
        <span className={cn('absolute -right-1 -bottom-1 grid size-[18px] place-items-center rounded-full border bg-card', mark.tone)} title={`${grade}: ${mark.definition}`}>
          <mark.icon className="size-[11px]" />
        </span>
      )}
    </span>
  );
}

/** Position of the token among the edition's ranked tokens, with the standout zone shaded. */
function RankBar({ rank, of }: { rank: number; of: number }) {
  const position = of > 1 ? (of - rank) / (of - 1) : 1;
  return (
    <span className="relative block h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <span className="absolute inset-y-0 right-0 bg-primary/15" style={{ width: `${methodology.watch.standoutShare * 100}%` }} />
      <span className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-primary/30 to-primary" style={{ width: `${Math.max(4, position * 100)}%` }} />
    </span>
  );
}

function TokenCell({ row, now }: { row: Row; now: State | null | undefined }) {
  return (
    <div className="flex items-start gap-3">
      <GradedAvatar row={row} />
      <div className="min-w-0 space-y-1.5">
        <Link to={`/autopsy/${row.mint}`} className="block leading-tight hover:text-primary">
          <b className="text-[14px]">{row.symbol.toUpperCase()}</b>
          <span className="block text-[11.5px] break-words text-muted-foreground">{row.name}</span>
        </Link>
        <div className="flex flex-wrap items-center gap-1.5">
          {row.lens && <GradeChip grade={row.lens.grade} />}
          <StateBadge state={row.state} />
          {now !== undefined && (now ? (now !== row.state && <span className="flex items-center gap-1 text-[11px] text-muted-foreground">now <StateBadge state={now} /></span>)
            : <span className="text-[11px] text-muted-foreground">not re-read</span>)}
        </div>
        <p className="text-[11.5px] text-muted-foreground">24h price <b className={cn('num', (row.change ?? 0) >= 0 ? 'text-alive' : 'text-zombie')}>{signedPct(row.change)}</b></p>
      </div>
    </div>
  );
}

function WhyCell({ row }: { row: Row }) {
  if (!row.lens) return <p className="text-[12.5px] leading-relaxed text-foreground/85"><Marked text={row.why} /></p>;
  return (
    <div className="space-y-2">
      <p className="text-[12.5px] leading-relaxed text-foreground/90"><Marked text={row.lens.reason} /></p>
      <ul className="grid gap-1">
        {row.lens.checks.map((check) => (
          <li key={check.key} className="flex items-start gap-1.5 text-[11.5px] leading-snug">
            {check.met ? <Check className="mt-px size-3.5 shrink-0 text-alive" /> : <X className="mt-px size-3.5 shrink-0 text-zombie/80" />}
            <span className={check.met ? 'text-foreground/80' : 'text-muted-foreground'}><Marked text={check.text} /></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function InterestCell({ row }: { row: Row }) {
  if (!row.lens) return <span className="text-[11.5px] text-muted-foreground">Not available for this token.</span>;
  return (
    <div className="space-y-2.5">
      <p className="text-[12.5px] leading-relaxed text-foreground/90"><Marked text={row.lens.interest} /></p>
      {row.lens.standouts.length > 0 && (
        <ul className="space-y-2">
          {row.lens.standouts.map((standout) => (
            <li key={standout.key} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-[11.5px]">
                <span className="font-semibold text-primary">{standout.tag}</span>
                <span className="text-muted-foreground num">#{standout.rank} of {standout.of}</span>
              </div>
              <RankBar rank={standout.rank} of={standout.of} />
              <p className="text-[11.5px] leading-snug text-foreground/75"><Marked text={standout.text} /></p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Tokens to watch in a Daily Research edition: the grade mark, why the token is listed and what makes it interesting. */
export function WatchTable({ watch, now }: { watch: Row[]; now: Record<string, State | null> | null }) {
  const shown = (['Golden', 'Revival', 'Clean'] as const);
  return (
    <div className="mt-2 space-y-3">
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11.5px] text-muted-foreground">
        {shown.map((grade) => <span key={grade} className="flex items-center gap-1.5"><GradeChip grade={grade} /> {grades[grade].definition}</span>)}
      </div>
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full min-w-[860px] table-fixed">
          <colgroup><col className="w-[24%]" /><col className="w-[36%]" /><col className="w-[40%]" /></colgroup>
          <thead>
            <tr className="border-b text-left text-[11.5px] text-muted-foreground">
              <th className="py-2 pr-4 font-medium">Token and grade</th>
              <th className="py-2 pr-4 font-medium">Why to watch</th>
              <th className="py-2 font-medium">What makes it interesting <span className="font-normal">· rank among the edition's trending tokens, top {Math.round(methodology.watch.standoutShare * 100)}% shaded</span></th>
            </tr>
          </thead>
          <tbody>
            {watch.map((row) => (
              <tr key={row.mint} className={cn('border-b border-border/50 align-top last:border-0', row.lens?.grade === 'Golden' && 'bg-[#f5c84c]/[0.04]')}>
                <td className="py-3 pr-4"><TokenCell row={row} now={now ? now[row.mint] : undefined} /></td>
                <td className="py-3 pr-4"><WhyCell row={row} /></td>
                <td className="py-3"><InterestCell row={row} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
