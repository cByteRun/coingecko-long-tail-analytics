import { ProviderLink } from './external';
import { useChartWidth } from '@/lib/chart-width';
import { ArrowRight, ArrowUp, ArrowDown, Info, Skull, TrendingUp, Moon, Activity, RefreshCw, HelpCircle, Sparkles, AlertTriangle, ShieldQuestion, Crown } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { isMarked, plain, segments } from '@shared/marks';
import { Link, useLocation } from 'react-router';
import { methodology } from '@shared/methodology';
import type { AutopsySources, LineKind, State } from '@shared/types';
import { evidenceSource, type EvidenceKind } from '@shared/sources';
import { coingeckoImage, iconTimeoutMs } from '@shared/icons';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export const stateColor: Record<State, string> = {
  Golden: 'var(--golden)', Alive: 'var(--alive)', Declining: 'var(--declining)', Zombie: 'var(--zombie)', Dormant: 'var(--dormant)', Reviving: 'var(--reviving)', Unknown: 'var(--unknown)',
};

export const stateTone: Record<State, string> = {
  Golden: 'text-golden bg-golden/12 border-golden/45',
  Alive: 'text-alive bg-alive/12 border-alive/35',
  Declining: 'text-declining bg-declining/12 border-declining/40',
  Zombie: 'text-zombie bg-zombie/12 border-zombie/40',
  Dormant: 'text-dormant bg-dormant/14 border-dormant/40',
  Reviving: 'text-reviving bg-reviving/12 border-reviving/40',
  Unknown: 'text-unknown bg-unknown/12 border-unknown/40',
};

export const stateIcon: Record<State, typeof Activity> = {
  Golden: Crown, Alive: Activity, Declining: TrendingUp, Zombie: Skull, Dormant: Moon, Reviving: RefreshCw, Unknown: HelpCircle,
};

export function StateBadge({ state, icon, className }: { state: State; icon?: boolean; className?: string }) {
  const Icon = state === 'Reviving' ? ArrowUp : state === 'Zombie' ? Skull : stateIcon[state];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md border px-2 py-[2px] text-[11.5px] font-medium leading-4 whitespace-nowrap', stateTone[state], className)}>
      {icon && <Icon className="size-3" />}
      {state}
    </span>
  );
}

export function Transition({ from, to }: { from: State; to: State }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <StateBadge state={from} />
      <ArrowRight className="size-3.5 text-muted-foreground" />
      <StateBadge state={to} />
    </span>
  );
}

const palette = ['#27e38a', '#9b7bf0', '#e8b73a', '#46c6e8', '#f0566b', '#f08a3c'];
/** Server icon route: the stored image, onchain metadata, or a monogram. */
export const tokenIcon = (mint: string) => `/api/tokens/${mint}/icon`;

export function TokenAvatar({ image, symbol, mint, size = 28, className }: { image: string | null; symbol: string; mint?: string; size?: number; className?: string }) {
  const color = palette[[...symbol].reduce((sum, char) => sum + char.charCodeAt(0), 0) % palette.length];
  // The stored image first, then the server icon route (onchain metadata or a monogram), then a local monogram.
  const sources = [coingeckoImage(image), mint ? tokenIcon(mint) : null].filter((value): value is string => !!value);
  const [failed, setFailed] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<string | null>(null);
  const source = sources.find((value) => !failed.includes(value));
  // A host that never answers fires no error event, so a source that has not loaded in time counts as failed.
  useEffect(() => {
    if (!source || loaded === source) return;
    const timer = setTimeout(() => setFailed((list) => (list.includes(source) ? list : [...list, source])), iconTimeoutMs);
    return () => clearTimeout(timer);
  }, [source, loaded]);
  return source ? (
    <img src={source} alt="" width={size} height={size} decoding="async" referrerPolicy="no-referrer" onLoad={() => setLoaded(source)} onError={() => setFailed((list) => [...list, source])}
      className={cn('shrink-0 rounded-full bg-muted object-cover ring-1 ring-white/10', className)} style={{ width: size, height: size }} />
  ) : (
    <span className={cn('grid shrink-0 place-items-center rounded-full font-bold ring-1 ring-white/10', className)}
      style={{ width: size, height: size, fontSize: `max(${size * 0.38}px, var(--avatar-font-min, 0px))`, background: `${color}22`, color }}>
      {symbol.slice(0, 2).toUpperCase()}
    </span>
  );
}

export function Delta({ value, suffix, className, invert }: { value: number | null; suffix: (value: number) => string; className?: string; invert?: boolean }) {
  if (value == null || !Number.isFinite(value)) return <span className={cn('text-muted-foreground', className)}>—</span>;
  const up = value >= 0;
  const good = invert ? !up : up;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span className={cn('inline-flex items-center gap-0.5 font-medium num', good ? 'text-alive' : 'text-zombie', className)}>
      <Icon className="size-3" />{suffix(value)}
    </span>
  );
}

export function DeltaPill({ value, label }: { value: number | null; label?: string }) {
  if (value == null) return <span className="rounded-md border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">{label ?? 'n/a'}</span>;
  const up = value >= 0;
  return (
    <span className={cn('inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium num',
      up ? 'bg-alive/12 text-alive' : 'bg-zombie/14 text-zombie')}>
      {up ? '▲' : '▼'} {up ? '+' : ''}{value.toFixed(0)} pp {label && <span className="text-muted-foreground">({label})</span>}
    </span>
  );
}

export const chartTooltipAppearance = {
  contentStyle: { background: '#0a1912', border: '1px solid #355849', borderRadius: 8, fontSize: 12, color: '#f0f8f4' },
  labelStyle: { color: '#f0f8f4', fontWeight: 600 },
  itemStyle: { color: '#d5e7de' },
};

export function InfoTip({ children }: { children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" className="text-muted-foreground hover:text-foreground cursor-help" aria-label="About this block">
          <Info className="size-[15px]" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-sm">{children}</TooltipContent>
    </Tooltip>
  );
}

export function Sparkline({ values, color, width = 64, height = 22, className }: { values: (number | null)[]; color: string; width?: number; height?: number; className?: string }) {
  const [container, measured] = useChartWidth<HTMLSpanElement>(width);
  const chartWidth = Math.min(width, measured);
  const points = values.map((value, index) => [index, value] as const).filter((point): point is readonly [number, number] => point[1] != null);
  if (points.length < 2) return <span className="text-muted-foreground text-xs">—</span>;
  const ys = points.map(([, y]) => y);
  const min = Math.min(...ys);
  const max = Math.max(...ys);
  const x = (index: number) => (index / (values.length - 1)) * (chartWidth - 2) + 1;
  const y = (value: number) => (max === min ? height / 2 : height - 2 - ((value - min) / (max - min)) * (height - 4));
  const d = points.map(([index, value], i) => `${i ? 'L' : 'M'}${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(' ');
  return (
    <span ref={container} className={cn('inline-block max-w-full', className)} style={{ width }}>
      <svg width={chartWidth} height={height} viewBox={`0 0 ${chartWidth} ${height}`} aria-hidden="true">
        <path d={d} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function Empty({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid place-items-center rounded-lg border border-dashed border-border/80 px-4 py-6 text-center text-[12.5px] text-muted-foreground', className)}>{children}</div>;
}

const artGlyphs = ['$', '%', '×', '#', '24h', '0.0', '↑', '↓', 'Σ', '$', '%', '×'];

/**
 * Decorative background: raw market glyphs drift into a prism and leave as a glowing finding card.
 * It shows what the product does (numbers in, conclusions out) and carries no data.
 */
export function InsightArt({ from = 'Market data', to = 'Finding', className }: { from?: string; to?: string; className?: string }) {
  return (
    <div className={cn('insight-art', className)} aria-hidden="true">
      <div className="ia-stream">
        {artGlyphs.map((glyph, index) => (
          <i key={index} style={{ '--i': index, '--y': `${12 + ((index * 37) % 76)}%` } as CSSProperties}>{glyph}</i>
        ))}
      </div>
      <span className="ia-from">{from}</span>
      <span className="ia-prism" />
      <div className="ia-card">
        <span className="ia-label"><Sparkles className="size-3" />{to}</span>
        <b /><b /><b />
      </div>
    </div>
  );
}

/**
 * The one question each screen answers, shown under its title. Interface copy: it names the screen's job, never a
 * finding. Every screen leads to the product's answer: which tokens changed state, why, and did the move hold.
 */
export const screenQuestion = {
  pulse: 'Where is trading heating up on backed pools, which tokens changed state, and did earlier signals hold?',
  feed: 'What moved since my last read, where is liquidity leaving, and did earlier moves hold?',
  screener: 'Which tokens sit in each state, where is liquidity moving, and who is trading them?',
  autopsy: 'Why did this token move, does liquidity back it, who traded around it, and did the move hold?',
  watchlist: 'Which tokens I saved changed state, lost liquidity or have Low Exit Capacity?',
  wallet: 'Which of my holdings are at risk: Zombie or Declining, losing liquidity, or at Low Exit Capacity?',
  survival: 'Which launches stay active, and which signals came before a token faded?',
  research: 'What is today’s publishable finding, with its evidence and outcome?',
} as const;

export function PageHeader({ title, description, children, jump, art, question }: {
  title: string; description: string; children?: ReactNode; jump?: { to: string; label: string };
  /** The screen's question, from `screenQuestion`. */
  question?: string;
  /** Labels of the background illustration: what goes in and what comes out on this screen. */
  art?: { from: string; to: string };
}) {
  const { search } = useLocation();
  return (
    <header className="screen-header flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <InsightArt from={art?.from} to={art?.to} />
      <div className="relative min-w-0 flex-1 basis-[min(100%,560px)]">
        <h1 className="screen-title">{title}</h1>
        {question && <p className="screen-question mt-2 inline-flex max-w-full items-start gap-2 border-l-2 border-primary/35 bg-primary/[0.07] px-2.5 py-1.5 sm:items-center sm:rounded-full sm:border sm:py-0.5 text-[12.5px] text-foreground/90"><HelpCircle className="mt-0.5 size-3.5 shrink-0 text-primary sm:mt-0" /><span className="hidden shrink-0 whitespace-nowrap text-muted-foreground sm:inline">This screen answers:</span> <span>{question}</span></p>}
        <p className="mt-2 max-w-[62ch] text-[14px] leading-relaxed text-muted-foreground">{description}</p>
        {jump && <Link to={jump.to.startsWith('#') ? { search, hash: jump.to } : jump.to} className="screen-jump mt-3 inline-flex items-center gap-2 text-sm font-medium text-primary">{jump.label}<ArrowRight aria-hidden="true" className="size-4" /></Link>}
      </div>
      {children && <div className="relative flex min-w-0 max-w-full flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function SolanaMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 20" className={cn('h-4 w-5', className)} aria-hidden>
      <defs>
        <linearGradient id="sol" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#9945ff" /><stop offset="1" stopColor="#14f195" /></linearGradient>
      </defs>
      <path d="M4 1h19l-3 4H1zM1 8h19l3 4H4zM4 15h19l-3 4H1z" fill="url(#sol)" />
    </svg>
  );
}

export function Attribution({ asOf, className }: { asOf: string | null; className?: string }) {
  return (
    <p className={cn('text-[11.5px] text-muted-foreground', className)}>
      Data: <ProviderLink provider="cg" href="https://www.coingecko.com/en/api" title="CoinGecko API" label="CoinGecko API" className="align-middle underline-offset-2 hover:underline" /> onchain · Solana
      {asOf && <> · snapshot {new Date(asOf).toISOString().slice(0, 16).replace('T', ' ')} UTC</>} · Methodology {methodology.version}
    </p>
  );
}

/**
 * Generated text with its snapshot values marked. The server marks every value it took from the snapshot;
 * methodology parameters stay plain. A value that differs from the previous render (another snapshot,
 * or a live refresh) gets a brighter marker and a short glow, with the earlier value in its title.
 */
export function Marked({ text, emphasis }: { text: string | null | undefined; emphasis?: string }) {
  const parts = text ? segments(text) : [];
  const values = parts.filter((part) => part.marked).map((part) => part.text);
  const shape = JSON.stringify(parts.map((part) => part.marked ? null : part.text));
  const previous = useRef<{ text: string; shape: string; values: string[] } | null>(null);
  const [changed, setChanged] = useState<Map<number, string>>(new Map());
  useEffect(() => {
    const before = previous.current;
    if (before && text && before.text !== text && before.shape === shape) {
      const next = new Map<number, string>();
      values.forEach((value, index) => { if (value !== before.values[index]) next.set(index, before.values[index]); });
      setChanged(next);
    } else if (before && before.text !== text) setChanged(new Map());
    previous.current = text ? { text, shape, values } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, shape]);
  if (!text) return null;
  if (!isMarked(text)) return <>{text}</>;
  const strong = emphasis ? plain(emphasis) : '';
  let index = -1;
  return (
    <>
      {parts.map((part, at) => {
        if (!part.marked) return <span key={at}>{part.text}</span>;
        index += 1;
        const was = changed.get(index);
        return (
          <mark key={`${at}-${part.text}`} className={cn('snap-mark', was != null && 'snap-mark-changed', strong && strong.includes(part.text) && 'text-primary')}
            title={was != null ? `Changed from ${was} at the previous read` : 'Value from this snapshot'}>
            {part.text}
          </mark>
        );
      })}
    </>
  );
}

/** Key to the two markers in generated text. */
export function MarkLegend({ className }: { className?: string }) {
  return (
    <p className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted-foreground', className)}>
      <span><mark className="snap-mark">42</mark> value from this snapshot</span>
      <span><mark className="snap-mark snap-mark-changed snap-mark-static">42</mark> changed since the previous read</span>
    </p>
  );
}

export function Emphasis({ text, highlight }: { text: string; highlight: string }) {
  if (isMarked(text)) return <Marked text={text} emphasis={highlight} />;
  const index = highlight ? text.indexOf(highlight) : -1;
  if (index < 0) return <>{text}</>;
  return <>{text.slice(0, index)}<span className="text-primary">{highlight}</span>{text.slice(index + highlight.length)}</>;
}

/**
 * Visual language for generated conclusions, kept apart from raw numbers:
 * finding = what the data means, change = what moved since an earlier read, risk = a position or exit warning,
 * caveat = a limit of the data. The text itself always comes from the API.
 */
export type FindingKind = LineKind;
const findingMeta: Record<FindingKind, { icon: typeof Info; label: string }> = {
  finding: { icon: Sparkles, label: 'Finding' },
  change: { icon: RefreshCw, label: 'What changed' },
  risk: { icon: AlertTriangle, label: 'Risk' },
  caveat: { icon: ShieldQuestion, label: 'Caveat' },
};

export function Finding({ kind = 'finding', label, children, className, size = 'md', delay = 0 }: {
  kind?: FindingKind; label?: ReactNode; children: ReactNode; className?: string; size?: 'sm' | 'md' | 'lg'; delay?: number;
}) {
  const { icon: Icon, label: fallback } = findingMeta[kind];
  return (
    <div className={cn('finding', `finding-${kind}`, `finding-${size}`, className)} style={delay ? { animationDelay: `${delay}ms, ${delay + 600}ms` } : undefined}>
      <p className="finding-label"><Icon aria-hidden="true" className="size-3.5" />{label ?? fallback}</p>
      <div className="finding-text">{typeof children === 'string' ? <Marked text={children} /> : children}</div>
    </div>
  );
}

/** Several generated lines: the first is the finding, the rest take the given kinds (caveat by default). */
export function Findings({ lines, kinds, className, size = 'sm' }: { lines: string[]; kinds?: FindingKind[]; className?: string; size?: 'sm' | 'md' }) {
  if (!lines.length) return null;
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {lines.map((text, index) => <Finding key={index} kind={kinds?.[index] ?? (index ? 'caveat' : 'finding')} size={size} delay={index * 90}>{text}</Finding>)}
    </div>
  );
}

/**
 * Where a block's data comes from on a page that mixes two sources: `snapshot` is stored at the snapshot and decides
 * the state; `live` was read from CoinGecko when the page opened and describes trading now. The time is the API's.
 */
const sourceTime = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
export function SourceTag({ kind, at, detail, className }: { kind: 'snapshot' | 'live' | 'kept'; at?: string | null; detail?: string; className?: string }) {
  const time = at ? sourceTime.format(new Date(at)) : null;
  return (
    <span className={cn('inline-flex max-w-full items-center gap-1 rounded border px-1.5 py-[1px] text-[10.5px] font-medium whitespace-normal sm:whitespace-nowrap',
      kind === 'snapshot' ? 'border-primary/40 text-primary' : 'border-[#4fb8ff]/45 text-[#4fb8ff]', className)}
      title={kind === 'snapshot' ? 'Stored at the snapshot: decides the state' : kind === 'kept' ? 'First read from CoinGecko after this move and kept with it: not part of the stored state'
        : 'Read from CoinGecko when the page opened: trading now, not part of the stored state'}>
      <span className="size-1.5 shrink-0 rounded-full" style={{ background: 'currentColor' }} />
      {kind === 'snapshot' ? 'At snapshot' : kind === 'kept' ? 'Kept with move, read' : 'Read on open'}{time ? ` ${time} UTC` : ''}{detail ? ` · ${detail}` : ''}
    </span>
  );
}

/** The source tag of one kind of Token Autopsy evidence, chosen by shared/sources.ts; nothing when the view has none. */
export function EvidenceTag({ sources, of, moveAt, detail, className }: { sources: AutopsySources & { liquidity?: 'coingecko' | 'snapshots' }; of: EvidenceKind; moveAt?: string | null; detail?: string; className?: string }) {
  const source = evidenceSource(sources, of, moveAt);
  return source ? <SourceTag kind={source.kind} at={source.at} detail={detail} className={className} /> : null;
}

/**
 * A closed section of secondary reads, so a screen leads with its question. Following an anchor that lives
 * inside it (from the Key insights rail or a link) opens it first and scrolls to the anchor.
 */
export function MoreSection({ title, hint, anchors, id, sectionTarget, defaultOpen = false, children }: { title: string; hint: string; anchors: string[]; id?: string; sectionTarget?: string; defaultOpen?: boolean; children: ReactNode }) {
  const { hash } = useLocation();
  const inside = anchors.includes(hash);
  const [open, setOpen] = useState(inside || defaultOpen);
  useEffect(() => {
    if (!inside) return;
    // Opening is enough: the shell scrolls to the hash once the section draws it.
    setOpen(true);
  }, [hash, inside]);
  return (
    <details id={id} data-section-target={sectionTarget} open={open} onToggle={(event) => setOpen(event.currentTarget.open)} className="group scroll-mt-16 rounded-xl border bg-card/40">
      <summary className="flex min-h-10 cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 text-[14px] font-semibold">
        <span>{title} <span className="ml-1 text-[12.5px] font-normal text-muted-foreground">{hint}</span></span>
        <span className="text-[12px] font-normal text-primary group-open:hidden">Show</span>
        <span className="hidden text-[12px] font-normal text-primary group-open:inline">Hide</span>
      </summary>
      {open && <div className="grid min-w-0 grid-cols-1 gap-3 px-3 pb-3">{children}</div>}
    </details>
  );
}
