import { templates, type Context } from './templates.ts';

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

const compact = (value: number, digits: number) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: digits }).format(value);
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
    case 'count': return Math.round(value).toLocaleString('en-US');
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

const placeholders = (text: string) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]);

/** Literal digits a template may contain: time windows, survival days and top-N wallet groups. */
const allowedLiterals = /\b\d+h\b|\bD\d+\+?|\b[Tt]op-\d+\b/g;
export const forbidden = /\b(will|would likely|likely to|probability|chance of|guaranteed?|scam|rug(ged|pull)?|wash[- ]trad\w*|manipulated|buy now|sell now|should (buy|sell))\b/i;

/** Checks from docs/VALIDATION.md#text-faithfulness. Returns the problems found, empty when the text may be published. */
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

const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Render one code in one context. The richest variant whose slots are all present is chosen,
 * ties broken by a weighted stable hash of code, context and seed. Returns null when no variant qualifies
 * or the result fails a check.
 */
export function say(code: string, context: Context, slots: Slots, seed: string): string | null {
  const entry = templates.find((template) => template.code === code && template.context === context);
  if (!entry) throw new Error(`No template for ${code} in ${context}`);
  const eligible = entry.variants.filter((variant) => placeholders(variant.text).every((name) => slots[name] != null));
  if (!eligible.length) return null;
  const richest = Math.max(...eligible.map((variant) => placeholders(variant.text).length));
  const pool = eligible.filter((variant) => placeholders(variant.text).length === richest);
  const total = pool.reduce((sum, variant) => sum + (variant.weight ?? 1), 0);
  let pick = hash(`${code}|${context}|${seed}`) % total;
  const variant = pool.find((candidate) => (pick -= candidate.weight ?? 1) < 0) ?? pool[0];
  const used = placeholders(variant.text).map((name) => format(slots[name]!));
  const text = upperFirst(variant.text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => format(slots[name]!)));
  const problems = check(text, used);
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
  const body = [first.replace(/\.$/, ''), ...rest.map((part) => (/^[A-Z][a-z]/.test(part) ? part.charAt(0).toLowerCase() + part.slice(1) : part).replace(/\.$/, ''))].join(', ');
  return `${body}.`;
}

/** Kind of a generated line from its code family: COV_ codes describe missing data and read as caveats. */
export const lineKind = (code: string): 'finding' | 'caveat' => (code.startsWith('COV_') ? 'caveat' : 'finding');
