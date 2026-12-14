import { Link } from 'react-router';
import { Check, Leaf, Minus, Sparkles, Star, TrendingUp, X } from 'lucide-react';
import { useState } from 'react';
import type { ResearchReport, State, TokenLens, WatchGrade, WatchLens } from '@shared/types';
import { methodology } from '@shared/methodology';
import { Marked, StateBadge, TokenAvatar } from '@/components/common';
import { ExternalIcons, usePoolOf } from '@/components/external';
import { signedPct, usd } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toggleWatch, useWatchlist } from '@/lib/saved';
import { plain } from '@shared/marks';
import { FlowBadge, LpChip, useFlowMap } from '@/components/liquidity';

type Row = ResearchReport['watch'][number];

/** Grade marks: Golden is the Golden state (a setup confirmed at the next snapshot), Revival is Reviving, Clean is Alive with few signals. */
export const grades: Record<WatchGrade, { icon: typeof Check; tone: string; ring: string; definition: string }> = {
  Golden: {
    icon: Sparkles, tone: 'border-[#f5c84c]/55 bg-[#f5c84c]/12 text-[#f5c84c]', ring: 'ring-[#f5c84c]',
    definition: `Golden state: a setup that passed all six Golden checks (clean net flow, two-way wallets under ${Math.round(methodology.golden.maxTwoWay * 100)}%, ${methodology.golden.minEntries}+ large entries held, holders +${Math.round(methodology.golden.holderGrowth * 100)}% in ${methodology.golden.holderHours}h, ${usd(methodology.golden.minReserve)}+ reserve, no Zombie signal) and held at the next snapshot`,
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

export function GradeDefinition({ grade }: { grade: WatchGrade }) {
  return <>{grades[grade].definition}</>;
}

export function GradeChip({ grade, className }: { grade: WatchGrade; className?: string }) {
  const { icon: Icon, tone } = grades[grade];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md border px-1.5 py-[1px] text-[11px] font-semibold leading-4 whitespace-nowrap', tone, className)}>
      <Icon className="size-3" />{grade}
    </span>
  );
}

/** Token avatar with the grade drawn as a ring and a corner mark. */
export function GradedAvatar({ image, mint, symbol, grade, size = 38, className }: {
  image: string | null; mint: string; symbol: string; grade?: WatchGrade | null; size?: number; className?: string;
}) {
  const mark = grade ? grades[grade] : null;
  const corner = Math.max(14, Math.round(size * 0.46));
  return (
    <span className="relative shrink-0">
      <TokenAvatar image={image} mint={mint} symbol={symbol} size={size} className={cn(mark && 'ring-2', mark?.ring, className)} />
      {mark && grade && (
        <span className={cn('absolute -right-1 -bottom-1 grid place-items-center rounded-full border bg-card', mark.tone)} style={{ width: corner, height: corner }}
          title={`${grade}: ${mark.definition}`} aria-label={grade}>
          <mark.icon style={{ width: corner * 0.62, height: corner * 0.62 }} />
        </span>
      )}
    </span>
  );
}

/** The six Golden checks, each met, not met or not read, with the token's value. */
export function LensChecks({ lens, className }: { lens: Pick<WatchLens, 'checks'>; className?: string }) {
  return (
    <ul aria-label="Golden checks" className={cn('grid gap-1.5', className)}>
      {lens.checks.map((check) => (
        <li key={check.key} className="flex items-start gap-1.5 text-[11.5px] leading-snug">
          {check.met ? <Check aria-label="Met" className="mt-px size-3.5 shrink-0 text-alive" />
            : check.missing ? <Minus aria-label="Not read" className="mt-px size-3.5 shrink-0 text-muted-foreground" />
              : <X aria-label="Not met" className="mt-px size-3.5 shrink-0 text-zombie/80" />}
          <span className={check.met ? 'text-foreground/80' : 'text-muted-foreground'}><Marked text={check.text} /></span>
        </li>
      ))}
    </ul>
  );
}

/** Standout measures as rank bars, or the line that says none stands out. */
export function LensStandouts({ lens, limit }: { lens: Pick<WatchLens, 'standouts' | 'interest'>; limit?: number }) {
  const items = lens.standouts.slice(0, limit);
  if (!items.length) return <p className="text-[12px] leading-snug text-muted-foreground"><Marked text={lens.interest} /></p>;
  return (
    <ul className="space-y-2">
      {items.map((standout) => (
        <li key={standout.key} className="space-y-1">
          <p className="flex items-baseline justify-between gap-2 text-[11.5px]"><span className="font-semibold text-primary">{standout.tag}</span><span className="text-muted-foreground num">#{standout.rank} of {standout.of}</span></p>
          <RankBar rank={standout.rank} of={standout.of} />
          <p className="text-[11.5px] leading-snug text-muted-foreground"><Marked text={standout.text} /></p>
        </li>
      ))}
    </ul>
  );
}

/** Standout tags as small chips with their rank, for compact rows. */
export function StandoutTags({ lens, limit = 2 }: { lens: Pick<TokenLens, 'standouts'>; limit?: number }) {
  return (
    <span className="flex flex-wrap gap-1">
      {lens.standouts.slice(0, limit).map((standout) => (
        <span key={standout.key} className="rounded border border-primary/30 bg-primary/5 px-1.5 py-px text-[10.5px] leading-4 whitespace-nowrap text-primary" title={plain(standout.text)}>
          {standout.tag} <span className="text-muted-foreground num">#{standout.rank}</span>
        </span>
      ))}
    </span>
  );
}


/** Grade definitions, from the parameters in shared/methodology.ts. */
export function GradeLegend({ className }: { className?: string }) {
  return (
    <ul aria-label="Watch grades" className={cn('grid gap-2 text-[11.5px] text-muted-foreground sm:grid-cols-3', className)}>
      {(['Golden', 'Revival', 'Clean'] as const).map((grade) => <li key={grade} className="rounded-lg border bg-background/50 p-2">
        <GradeChip grade={grade} />
        <p className="mt-1 leading-snug"><GradeDefinition grade={grade} /></p>
      </li>)}
    </ul>
  );
}

/** Position of the token among the edition's ranked tokens, with the standout zone shaded. */
export function RankBar({ rank, of }: { rank: number; of: number }) {
  const position = of > 1 ? (of - rank) / (of - 1) : 1;
  return (
    <span className="relative block h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <span className="absolute inset-y-0 right-0 bg-primary/15" style={{ width: `${methodology.watch.standoutShare * 100}%` }} />
      <span className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-primary/30 to-primary" style={{ width: `${Math.max(4, position * 100)}%` }} />
    </span>
  );
}

function TokenCell({ row, now, snapshotId }: { row: Row; now: State | null | undefined; snapshotId?: number }) {
  const poolOf = usePoolOf();
  const saved = useWatchlist().includes(row.mint);
  const [saveError, setSaveError] = useState(false);
  const symbol = row.symbol.toUpperCase();
  return (
    <div className="flex items-start gap-3">
      <GradedAvatar image={row.image} mint={row.mint} symbol={row.symbol} grade={row.lens?.grade} />
      <div className="min-w-0 space-y-1.5">
        <Link to={`/autopsy/${row.mint}${snapshotId == null ? '' : `?snapshot=${snapshotId}`}#watch-grade`} className="block leading-tight hover:text-primary">
          <b className="text-[14px]">{symbol}</b>
          <span className="block text-[11.5px] break-words text-muted-foreground">{row.name}</span>
        </Link>
        <div className="flex flex-wrap items-center gap-1.5">
          {row.lens && <GradeChip grade={row.lens.grade} />}
          <StateBadge state={row.state} />
        </div>
        <ExternalIcons mint={row.mint} pool={('pool' in row ? (row as { pool?: string }).pool : undefined) ?? poolOf.get(row.mint)} />
        {now !== undefined && <div className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
          Latest snapshot {now ? <StateBadge state={now} /> : <span>· no new observation</span>}
        </div>}
        <button type="button" aria-pressed={saved} aria-label={saved ? `Remove $${symbol} from My watchlist` : `Save $${symbol} to My watchlist`}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          onClick={() => setSaveError(!toggleWatch(row.mint))}><Star className={cn('size-3.5', saved && 'fill-primary')} />{saved ? 'Saved by you' : 'Save to My watchlist'}</button>
        {saveError && <p role="status" className="text-xs">Could not save this token in this browser.</p>}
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
      <LensChecks lens={row.lens} className="border-t border-border/60 pt-2" />
    </div>
  );
}

function InterestCell({ row }: { row: Row }) {
  if (!row.lens) return <span className="text-[11.5px] text-muted-foreground">Not available for this token.</span>;
  return <div className="space-y-2.5"><LensStandouts lens={row.lens} /></div>;
}

/** Tokens to watch in a Daily Research edition: the grade mark, why the token is listed and what makes it interesting. */
export function WatchTable({ watch, now, snapshotId }: { watch: Row[]; now: Record<string, State | null> | null; snapshotId?: number }) {
  const flows = useFlowMap();
  return (
    <div className="mt-2 space-y-3">
      <GradeLegend />
      <p className="text-[11.5px] text-muted-foreground">Rank bars compare tokens in this edition’s trending sample. The top {Math.round(methodology.watch.standoutShare * 100)}% is shaded.</p>
      <div className="grid gap-2">
        {watch.map((row) => (
          <article key={row.mint} aria-label={row.symbol} className={cn('grid min-w-0 gap-3 rounded-lg border p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1.5fr)]', row.lens?.grade === 'Golden' && 'border-[#f5c84c]/35 bg-[#f5c84c]/[0.04]')}>
            <div className="min-w-0 space-y-2"><TokenCell row={row} now={now ? now[row.mint] : undefined} snapshotId={snapshotId} />
              {flows.get(row.mint) && flows.get(row.mint)!.level !== 'Unknown' && <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground" title="Liquidity Flow in the newest snapshot, not at publication">Liquidity now <FlowBadge flow={flows.get(row.mint)!} /><LpChip lp={flows.get(row.mint)!.lp} /></p>}</div>
            <section><h4 className="mb-1 text-xs font-semibold text-muted-foreground">Why to watch</h4><WhyCell row={row} /></section>
            <section><h4 className="mb-1 text-xs font-semibold text-muted-foreground">Standout measures</h4><InterestCell row={row} /></section>
          </article>
        ))}
      </div>
    </div>
  );
}
