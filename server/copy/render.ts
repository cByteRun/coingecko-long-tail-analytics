import { markClose, markOpen, plain } from '../../shared/marks.ts';
import { templates, type Context } from './templates.ts';

/**
 * Slots that hold methodology parameters. They do not change between snapshots, so they are not marked.
 * Every key of `constants` in narratives.ts belongs here (checked in copy.test.ts).
 */
export const parameterSlots = new Set([
  'signals_total', 'zombie_score', 'min_trades', 'min_lifecycle_reserve', 'min_wallets', 'expansion_age', 'revival_rate',
  'decline_hold', 'wallet_min_reserve', 'exit_high', 'exit_medium', 'zombie_share_high', 'watch_score', 'curve_min', 'd1_min',
  'version', 'sector_min', 'segment_min', 'track_hours', 'day_hours', 'probe_usd', 'flow_move', 'flow_hours', 'outcome_hours',
  'golden_signals', 'golden_reserve', 'flow_edge', 'flow_hours', 'max_two_way', 'entry_share', 'min_entries', 'hold_conviction',
  'holder_growth', 'holder_hours', 'golden_reserve_drop', 'standout_share', 'fade_drop', 'reserve_window', 'window_hours', 'change_min',
  'churn_moves', 'churn_hours', 'settled_snapshots', 'settled_hours', 'lead_min', 'confirm_min',
]);

/** A typed value for a template slot. `null` means the input is missing and the clause that needs it is dropped. */
export type Kind = 'usd' | 'pct' | 'pp' | 'points' | 'change' | 'count' | 'x' | 'num' | 'text' | 'ticker' | 'time';
export interface Slot { kind: Kind; value: number | string }
export type Slots = Record<string, Slot | null | undefined>;

const finite = (value: number | null | undefined): value is number => value != null && Number.isFinite(value);
const make = (kind: Kind) => (value: number | null | undefined): Slot | null => (finite(value) ? { kind, value } : null);

/** Slot constructors. Each returns null for a missing or non-finite value. */
export const slot = {
  usd: make('usd'),
  pct: make('pct'),
  pp: make('pp'),
  /** Unsigned percentage points, for text that already says up or down. */
  points: (value: number | null | undefined) => make('points')(value == null ? null : Math.abs(value)),
  change: make('change'),
  count: make('count'),
  x: make('x'),
  num: make('num'),
  text: (value: string | null | undefined): Slot | null => (value ? { kind: 'text', value } : null),
  ticker: (value: string | null | undefined): Slot | null => (value ? { kind: 'ticker', value } : null),
  time: (value: string | Date | null | undefined): Slot | null => (value ? { kind: 'time', value: new Date(value).toISOString() } : null),
};

// Building an Intl.NumberFormat costs far more than formatting with one, so each is built once.
const compactFormats = new Map<number, Intl.NumberFormat>();
const compact = (value: number, digits: number) => {
  let formatter = compactFormats.get(digits);
  if (!formatter) compactFormats.set(digits, formatter = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: digits }));
  return formatter.format(value);
};
const counts = new Intl.NumberFormat('en-US');
const percent = (value: number) => {
  const scaled = Math.abs(value * 100);
  // A share that rounds to zero is still above zero: say so instead of printing 0.0%.
  if (scaled > 0 && scaled < 0.05) return `${value < 0 ? '−' : ''}<0.1%`;
  return `${(value * 100).toFixed(scaled > 0 && scaled < 10 ? 1 : 0)}%`;
};

/** One formatter for every slot kind, so the same number reads the same on screens, cards and posts. */
export function format({ kind, value }: Slot): string {
  if (typeof value === 'string') {
    if (kind === 'ticker') return `$${value.trim().toUpperCase()}`;
    if (kind === 'time') return `${value.slice(0, 16).replace('T', ' ')} UTC`;
    return value;
  }
  switch (kind) {
    case 'usd': return `${value < 0 ? '−' : ''}$${compact(Math.abs(value), 1)}`;
    case 'pct': return percent(value);
    case 'change': return `${value > 0 ? '+' : value < 0 ? '−' : ''}${percent(Math.abs(value))}`;
    case 'pp': return `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(1)} pp`;
    case 'points': return `${Math.abs(value).toFixed(1)} pp`;
    case 'count': return counts.format(Math.round(value));
    case 'x': return `${Math.abs(value) < 1 ? value.toFixed(2) : value.toFixed(1)}×`;
    case 'num': return value.toFixed(1);
    default: return String(value);
  }
}

/** FNV-1a: a stable hash, so a snapshot always renders the same variant. */
export function hash(text: string) {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value;
}

const parsed = new Map<string, string[]>();
const placeholders = (text: string) => {
  let names = parsed.get(text);
  if (!names) parsed.set(text, names = [...text.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]));
  return names;
};

/** Literal digits a template may contain: time windows, survival days and top-N wallet groups. */
const allowedLiterals = /\b\d+h\b|\bD\d+\+?|\b[Tt]op-\d+\b/g;
export const forbidden = /\b(will|would likely|likely to|probability|chance of|guaranteed?|scam|rug(ged|pull)?|wash[- ]trad\w*|manipulated|buy now|sell now|should (buy|sell))\b/i;

/** Checks from docs/VALIDATION_CASES.md#text-faithfulness. Returns the problems found, empty when the text may be published. */
export function check(text: string, values: string[]): string[] {
  const problems: string[] = [];
  if (/undefined|NaN|\bnull\b|\{\{|\}\}/.test(text)) problems.push('empty slot');
  let rest = text;
  for (const value of [...values].sort((a, b) => b.length - a.length)) {
    // Match a value only where it is not part of a longer number, so "4" does not erase the 4 in "24h".
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    rest = rest.replace(new RegExp(`(?<![\\d.,])${escaped}(?![\\d]|[.,]\\d)`, 'g'), ' ');
  }
  if (/\d/.test(rest.replace(allowedLiterals, ' '))) problems.push('number not traced to a slot');
  if (forbidden.test(text)) problems.push('forbidden wording');
  return problems;
}

const upperFirst = (text: string) => {
  const index = text.startsWith(markOpen) ? 1 : 0;
  return text.slice(0, index) + text.charAt(index).toUpperCase() + text.slice(index + 1);
};

let index: Map<string, (typeof templates)[number]> | undefined;
/** Templates by code and context; the first entry wins, as `find` did. */
const templateIndex = () => {
  if (!index) {
    index = new Map();
    for (const template of templates) if (!index.has(`${template.code}|${template.context}`)) index.set(`${template.code}|${template.context}`, template);
  }
  return index;
};

/**
 * Render one code in one context. The richest variant whose slots are all present is chosen,
 * ties broken by a weighted stable hash of code, context and seed. Returns null when no variant qualifies
 * or the result fails a check.
 */
export function say(code: string, context: Context, slots: Slots, seed: string): string | null {
  const entry = templateIndex().get(`${code}|${context}`);
  if (!entry) throw new Error(`No template for ${code} in ${context}`);
  const eligible = entry.variants.filter((variant) => placeholders(variant.text).every((name) => slots[name] != null));
  if (!eligible.length) return null;
  const richest = Math.max(...eligible.map((variant) => placeholders(variant.text).length));
  const pool = eligible.filter((variant) => placeholders(variant.text).length === richest);
  const total = pool.reduce((sum, variant) => sum + (variant.weight ?? 1), 0);
  let pick = hash(`${code}|${context}|${seed}`) % total;
  const variant = pool.find((candidate) => (pick -= candidate.weight ?? 1) < 0) ?? pool[0];
  const used = placeholders(variant.text).map((name) => plain(format(slots[name]!)));
  // Snapshot values are marked for the screen. Parameters, text that already carries marks and whole passages
  // (a stored reason inserted as a text slot) go in as is: a passage is not one value.
  const passage = (name: string) => slots[name]!.kind === 'text' && plain(format(slots[name]!)).trim().split(/\s+/).length > 4;
  const fill = (name: string) => {
    const value = format(slots[name]!);
    return parameterSlots.has(name) || value.includes(markOpen) || passage(name) ? value : `${markOpen}${value}${markClose}`;
  };
  const text = upperFirst(variant.text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => fill(name)));
  const problems = check(plain(text), used);
  if (problems.length) {
    console.warn(`Copy ${code}/${context} dropped: ${problems.join(', ')}: ${text}`);
    return null;
  }
  return text;
}

/** Join rendered clauses with a separator, dropping missing ones. */
export const join = (parts: (string | null | undefined)[], separator = ' ') => parts.filter(Boolean).join(separator);

/** A sentence from a main clause and optional trailing clauses: "Main, extra, extra." */
export function sentence(parts: (string | null | undefined)[]) {
  const [first, ...rest] = parts.filter(Boolean) as string[];
  if (!first) return null;
  const lower = (part: string) => part.replace(/^([\u2063]?)([A-Z])(?=[a-z])/, (_, mark: string, letter: string) => mark + letter.toLowerCase());
  const body = [first.replace(/\.$/, ''), ...rest.map((part) => lower(part).replace(/\.$/, ''))].join(', ');
  return `${body}.`;
}

/** Kind of a generated line from its code family: COV_ codes describe missing data and read as caveats. */
export const lineKind = (code: string): 'finding' | 'caveat' => (code.startsWith('COV_') ? 'caveat' : 'finding');
