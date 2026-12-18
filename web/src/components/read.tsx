import { ArrowRight, BarChart3, Droplet, Repeat, ShieldQuestion, Sparkles, Users, Activity } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { ExitLevel, LifecycleRead, ReadVisual, Signal, State } from '@shared/types';
import { Finding, Marked, StateBadge, TokenAvatar, stateColor, stateIcon } from '@/components/common';
import { Hint, Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const percentFormat = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });
const dollarFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
import { cn } from '@/lib/utils';

/** Icon per Zombie signal, the same set as Token Autopsy. */
export const signalIcon: Record<Signal['key'], typeof Repeat> = { repetition: Repeat, cycling: Activity, concentration: Users, turnover: Droplet, noExpansion: BarChart3 };
const levelColor: Record<ExitLevel, string> = { High: 'var(--alive)', Medium: 'var(--declining)', Low: 'var(--zombie)', Unknown: 'var(--unknown)' };

/** A state as an icon disc in its colour. */
function StateDisc({ state, size = 34 }: { state: State; size?: number }) {
  const Icon = stateIcon[state];
  return (
    <span className="grid shrink-0 place-items-center rounded-full border" title={state}
      style={{ width: size, height: size, color: stateColor[state], borderColor: `color-mix(in srgb, ${stateColor[state]} 55%, transparent)`, background: `color-mix(in srgb, ${stateColor[state]} 14%, transparent)` }}>
      <Icon style={{ width: size * 0.5, height: size * 0.5 }} />
    </span>
  );
}

/** A step's one-line label, generated on the server. */
function StepTag({ text }: { text: string | null }) {
  if (!text) return null;
  return <span className="read-tag"><Marked text={text} /></span>;
}

function MoveVisual({ move }: { move: NonNullable<ReadVisual['move']> }) {
  return (
    <div className="read-visual flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
      <span className="flex shrink-0 items-center gap-2.5">
        <TokenAvatar image={move.token.image} mint={move.token.mint} symbol={move.token.symbol} size={36} />
        {move.from && <><StateDisc state={move.from} /><span className="read-flow" aria-hidden="true" /></>}
        <StateDisc state={move.to} size={40} />
      </span>
      <span className="min-w-0 flex-1 basis-28 text-[12px] leading-tight text-muted-foreground">
        {move.from ? <>{move.from} <ArrowRight className="inline size-3" /> <b className="text-foreground">{move.to}</b></> : <b className="text-foreground">{move.to}</b>}
        {move.at && <span className="block num">{new Date(move.at).toISOString().slice(5, 16).replace('T', ' ')} UTC</span>}
      </span>
    </div>
  );
}

function MovesVisual({ moves }: { moves: NonNullable<ReadVisual['moves']> }) {
  const total = Math.max(1, ...moves.into.map((item) => item.count));
  return (
    <div className="read-visual flex flex-col gap-2.5">
      {moves.tokens.length > 0 && (
        <div className="flex items-center">
          {moves.tokens.map((token, index) => (
            <Tooltip key={token.mint}>
              <TooltipTrigger asChild>
                <Link to={`/autopsy/${token.mint}`} aria-label={`$${token.symbol}: ${token.from} → ${token.to}`} className="relative -ml-2 first:ml-0 rounded-full ring-2 ring-card transition-transform hover:z-10 hover:-translate-y-0.5" style={{ zIndex: moves.tokens.length - index }}>
                  <TokenAvatar image={token.image} mint={token.mint} symbol={token.symbol} size={32} />
                  <span className="absolute -right-1 -bottom-1"><StateDisc state={token.to} size={16} /></span>
                </Link>
              </TooltipTrigger>
              <TooltipContent>${token.symbol}: {token.from} → {token.to}</TooltipContent>
            </Tooltip>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-1">
        {moves.into.filter((item) => item.count > 0).map((item) => (
          <div key={item.state} className="flex items-center gap-2 text-[11.5px]">
            <span className="w-[74px] shrink-0 text-muted-foreground">into {item.state}</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/8"><span className="block h-full rounded-full" style={{ width: `${(item.count / total) * 100}%`, background: stateColor[item.state] }} /></span>
            <span className="w-6 text-right font-semibold num">{item.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SignalsVisual({ signals }: { signals: NonNullable<ReadVisual['signals']> }) {
  return (
    <div className="read-visual">
      <div className="flex items-center gap-1.5">
        {signals.items.map((item) => {
          const Icon = signalIcon[item.key];
          return (
            <Hint key={item.key} trigger={
              <button type="button" aria-label={item.label} className={cn('read-signal', item.hit && 'read-signal-hit')}>
                <Icon className="size-4" aria-hidden="true" />
              </button>
            }>
              {item.label}: {item.hit ? 'fired' : 'not fired'}
            </Hint>
          );
        })}
        <span className="ml-1 text-[12px] text-muted-foreground"><b className="text-foreground num">{signals.fired}</b> of {signals.total} · Zombie at {signals.needed}</span>
      </div>
    </div>
  );
}

function TopSignalVisual({ top }: { top: NonNullable<ReadVisual['topSignal']> }) {
  const Icon = signalIcon[top.key];
  return (
    <div className="read-visual flex items-center gap-2.5">
      <span className="read-signal read-signal-hit"><Icon className="size-4" /></span>
      <span className="flex flex-1 gap-[3px]" aria-label={`${top.count} of ${top.of}`}>
        {Array.from({ length: Math.min(top.of, 30) }, (_, index) => <span key={index} className={cn('h-3 flex-1 rounded-[2px]', index < Math.round((top.count / top.of) * Math.min(top.of, 30)) ? 'bg-zombie/80' : 'bg-white/10')} />)}
      </span>
      <span className="text-[12px] text-muted-foreground"><b className="text-foreground num">{top.count}</b>/{top.of}</span>
    </div>
  );
}

export function ExitPositionScale({ exit, reserve, holderUsd, bands }: {
  exit: NonNullable<ReadVisual['exit']>;
  reserve?: number | null;
  holderUsd?: number | null;
  bands?: { highUsd: number; mediumUsd: number } | null;
}) {
  const rows = [
    { label: 'Screener reference', ...exit.probe, marker: 'A' },
    ...(exit.basis === 'holder' ? [{ label: 'Estimated holder', usd: holderUsd, share: exit.share, level: exit.level, marker: 'B' }] : []),
  ];
  const max = Math.max(exit.medium * 1.5, ...rows.map((row) => (row.share ?? 0) * 1.08));
  const axis = (ratio: number) => ratio / max * 100;
  const percent = (ratio: number) => percentFormat.format(ratio);
  const dollars = (value: number) => dollarFormat.format(value);

  return (
    <div className="read-visual space-y-3" role="group" aria-label="Exit Capacity by position size">
      <div className="flex flex-wrap justify-between gap-x-2 text-xs text-muted-foreground">
        <span>Position as % of main pool reserve</span>
        {reserve != null && <strong className="num text-foreground">{dollars(reserve)} reserve</strong>}
      </div>
      {rows.map(({ label, usd, share, level, marker }) => (
        <div key={marker} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
            <span className="flex flex-wrap items-center gap-1.5">
              <span aria-hidden="true" className="grid size-4 place-items-center rounded-full bg-white/10 text-[10px]">{marker}</span>
              {label}
              {usd != null && <strong className="num">{marker === 'B' ? '≈' : ''}{dollars(usd)}</strong>}
            </span>
            <span className="flex items-center gap-1.5">
              {share != null && <span className="num text-muted-foreground">{percent(share)}</span>}
              <strong className="rounded-full border border-current px-1.5 py-0.5" style={{ color: levelColor[level] }}>{level}</strong>
            </span>
          </div>
        </div>
      ))}
      {rows.some((row) => row.share != null) && <div aria-hidden="true" className="relative flex h-2 rounded-full">
        <span className="rounded-l-full bg-alive/35" style={{ width: `${axis(exit.high)}%` }} />
        <span className="bg-declining/35" style={{ width: `${axis(exit.medium - exit.high)}%` }} />
        <span className="flex-1 rounded-r-full bg-zombie/35" />
        {rows.map(({ share, level, marker }) => share != null && (
          <span key={marker} className={cn('absolute grid size-4 -translate-x-1/2 place-items-center rounded-full border border-background text-[9px] font-bold text-background', marker === 'A' ? '-top-2.5' : 'top-1')}
            style={{ left: `${axis(share)}%`, background: levelColor[level] }}>{marker}</span>
        ))}
      </div>}
      <div className="relative mt-5 h-4 text-[10px] text-muted-foreground num" aria-label={`High through ${percent(exit.high)}, Medium through ${percent(exit.medium)}, Low above`}>
        <span className="absolute left-0">0%</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${axis(exit.high)}%` }}>{percent(exit.high)}</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${axis(exit.medium)}%` }}>{percent(exit.medium)}</span>
      </div>
      {bands && (
        <dl className="grid grid-cols-3 gap-2 border-t pt-2 text-[11px]">
          <div><dt className="font-semibold text-alive">High</dt><dd className="num text-muted-foreground">Up to ≈{dollars(bands.highUsd)}</dd></div>
          <div><dt className="font-semibold text-declining">Medium</dt><dd className="num text-muted-foreground">Through ≈{dollars(bands.mediumUsd)}</dd></div>
          <div><dt className="font-semibold text-zombie">Low</dt><dd className="num text-muted-foreground">Above ≈{dollars(bands.mediumUsd)}</dd></div>
        </dl>
      )}
    </div>
  );
}

function PoolsVisual({ pools }: { pools: NonNullable<ReadVisual['pools']> }) {
  return (
    <div className="read-visual">
      <div className="flex flex-wrap gap-1.5" aria-label="Exit level per Zombie pool">
        {pools.levels.map((level, index) => (
          <span key={index} className="grid size-5 place-items-center rounded-full border" title={`Exit Capacity ${level}`}
            style={{ borderColor: `color-mix(in srgb, ${levelColor[level]} 60%, transparent)`, background: `color-mix(in srgb, ${levelColor[level]} 22%, transparent)` }}>
            <Droplet className="size-2.5" style={{ color: levelColor[level] }} />
          </span>
        ))}
      </div>
      <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-muted-foreground">
        {(['High', 'Medium', 'Low'] as ExitLevel[]).map((level) => <span key={level} className="flex items-center gap-1"><span className="size-2 rounded-full" style={{ background: levelColor[level] }} />{level}</span>)}
        <span>one dot per Zombie pool, ${pools.probeUsd.toLocaleString('en-US')} position</span>
      </p>
    </div>
  );
}

/**
 * The read every main screen leads with: what happened, why, and what it means for a position.
 * Text, labels and notices come from the API; the figures are drawn from `read.visual`.
 */
export function LifecycleReadCard({ read, title = 'The read', question, className, compact, links, id, traders }: {
  read: LifecycleRead; title?: string; question?: string; className?: string; compact?: boolean;
  /** Who traded: evidence placed in step 2 beside the rule, e.g. Participant Breakdown. */
  traders?: ReactNode;
  links?: { move: string; evidence: string; position: string };
  /** Anchor of the card; its steps get `${id}-what`, `${id}-why` and `${id}-position` for the insight rail. */
  id?: string;
}) {
  const tone = read.plain ? stateColor[read.plain.state] : 'var(--primary)';
  const { visual } = read;
  return (
    <section id={id} aria-label={title} className={cn('read-card signal-enter', id && 'scroll-mt-20', compact && 'read-card-compact', className)}>
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="read-eyebrow"><Sparkles aria-hidden="true" className="size-3.5" />{title}</p>
        {question && !compact && <p className="text-[13px] text-muted-foreground">{question}</p>}
      </header>
      <ol className={cn('mt-3 grid grid-cols-1 gap-3', !compact && 'lg:grid-cols-3')}>
        <li id={id && `${id}-what`} className="read-step scroll-mt-20">
          <span className="read-step-n">1</span>
          <p className="read-step-title">What happened <StepTag text={read.tags.what} /></p>
          {visual.move && <MoveVisual move={visual.move} />}
          {visual.moves && <MovesVisual moves={visual.moves} />}
          <p className={cn('leading-snug text-foreground', compact ? 'text-[13px]' : 'text-[14.5px] font-medium')}><Marked text={read.what} /></p>
          {read.plain && (
            <div className="mt-2.5 rounded-lg border px-3 py-2 text-[12.5px] leading-snug" style={{ borderColor: `color-mix(in srgb, ${tone} 40%, transparent)`, background: `color-mix(in srgb, ${tone} 8%, transparent)` }}>
              <p className="flex items-center gap-1.5 font-semibold" style={{ color: tone }}><StateBadge state={read.plain.state} icon /> {read.plain.tag}</p>
              {!compact && <p className="mt-1 text-foreground/80">{read.plain.text}</p>}
            </div>
          )}
          {links && <Link className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline" to={links.move}>View timeline <ArrowRight className="size-3" /></Link>}
        </li>
        <li id={id && `${id}-why`} className="read-step scroll-mt-20">
          <span className="read-step-n">2</span>
          <p className="read-step-title">Why <StepTag text={read.tags.why} /></p>
          {visual.signals && visual.signals.fired > 0 && <SignalsVisual signals={visual.signals} />}
          {visual.topSignal && <TopSignalVisual top={visual.topSignal} />}
          <ul className="flex flex-col gap-1.5 text-[13px] leading-snug text-foreground/90">
            {read.why.slice(0, compact ? 2 : 3).map((line) => <li key={line} className="flex gap-2"><span aria-hidden="true" className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary" /><span><Marked text={line} /></span></li>)}
          </ul>
          {read.pairs.length > 0 && (
            <table className="mt-2.5 w-full text-[12.5px]">
              <caption className="pb-1 text-left text-[11px] font-semibold tracking-[.1em] text-muted-foreground uppercase">At the move</caption>
              <tbody>
                {read.pairs.slice(0, compact ? 3 : 4).map((pair) => (
                  <tr key={pair.label} className="border-t border-white/5">
                    <td className="py-1 text-muted-foreground">{pair.label}</td>
                    <td className="py-1 text-right num text-muted-foreground">{pair.before}</td>
                    <td className="px-1.5 py-1 text-center text-muted-foreground">→</td>
                    <td className="py-1 text-right num font-semibold"><mark className="snap-mark">{pair.after}</mark></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {traders && <div className="mt-2.5">{traders}</div>}
          {links && <Link className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline" to={links.evidence}>Inspect evidence <ArrowRight className="size-3" /></Link>}
        </li>
        <li id={id && `${id}-position`} className="read-step scroll-mt-20">
          <span className="read-step-n">3</span>
          <p className="read-step-title">What it means for a position <StepTag text={read.tags.position} /></p>
          {visual.exit && <ExitPositionScale exit={visual.exit} />}
          {visual.pools && visual.pools.levels.length > 0 && <PoolsVisual pools={visual.pools} />}
          {read.position
            ? <Finding kind={read.positionKind} size="sm" label={read.positionKind === 'caveat' ? 'Not enough data' : read.positionKind === 'risk' ? 'Exit risk' : 'Exit room'}>{read.position}</Finding>
            : null}
          {links && <Link className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline" to={links.position}>Compare positions <ArrowRight className="size-3" /></Link>}
        </li>
      </ol>
      {read.notices.length > 0 && (
        <p className="mt-3 flex flex-wrap gap-2">
          {read.notices.map((note) => <span key={note} className="read-notice"><ShieldQuestion aria-hidden="true" className="size-3.5" />{note}</span>)}
        </p>
      )}
    </section>
  );
}
