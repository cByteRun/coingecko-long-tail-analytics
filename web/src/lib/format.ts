// Relative so scripts/check-formats.ts can run this file under Node without the Vite alias.
import { xFooter, xLength, xLimit } from '../../../shared/share.ts';
import { plain } from '../../../shared/marks.ts';
import type { ResearchReport } from '@shared/types';

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const full = new Intl.NumberFormat('en-US');
const cardNumber = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });

export const researchPng = (id: string) => `/api/research/${id}/card.png?v=3`;

export function attributedPost(lines: string[], link: string) {
  const attribution = xFooter;
  const fits = (text: string) => xLength(text) <= xLimit;
  const included: string[] = [];
  // Marks highlight snapshot values on screen; a post carries plain text.
  for (const line of lines.filter(Boolean).map(plain)) {
    if (fits([...included, line, attribution].join('\n'))) included.push(line);
  }
  const text = [...included, attribution].join('\n');
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(link).hostname);
  const linked = `${text}\n${link}`;
  return !isLocal && fits(linked) ? linked : text;
}

export function researchPost(report: ResearchReport, link: string) {
  const finding = plain(report.post).replace(
    /^(\d+ of \d+) trending Solana tokens are trading like zombies today \((\d+%)\)\.[\s\S]*$/,
    'Token Pulse: $1 trending Solana tokens ($2) showed at least 3 of 5 zombie signals. Heuristic, manipulation not proven.',
  );
  const metrics = ['Trending Liquidity', 'Trending Volume (24h)', 'Active Wallets (24h, by pool)']
    .map((label) => report.kpis.find((kpi) => kpi.label === label)?.value);
  const [liquidity, volume, wallets] = metrics;
  const figures = [
    liquidity == null ? '' : `$${cardNumber.format(liquidity)} liquidity`,
    volume == null ? '' : `$${cardNumber.format(volume)} vol (24h)`,
    wallets == null ? '' : `${cardNumber.format(wallets)} pool wallets (24h)`,
  ].filter(Boolean).join(', ');
  return attributedPost([finding, figures && `${figures}.`], link);
}

export const usd = (value: number | null | undefined, digits = 1) => {
  if (value == null || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 1000) return sign + '$' + new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: digits }).format(abs).replace('K', 'K');
  if (abs >= 1) return sign + '$' + abs.toFixed(abs >= 100 ? 0 : 2);
  return sign + '$' + price(abs).slice(1);
};

export const price = (value: number | null | undefined) => {
  if (value == null || !Number.isFinite(value)) return '—';
  if (value >= 1) return '$' + value.toFixed(value >= 100 ? 2 : 4);
  if (value === 0) return '$0';
  const digits = Math.min(12, Math.max(4, -Math.floor(Math.log10(value)) + 3));
  return '$' + value.toFixed(digits);
};

export const count = (value: number | null | undefined) => (value == null ? '—' : full.format(Math.round(value)));
export const short = (value: number | null | undefined) => (value == null ? '—' : compact.format(value));

/** Share 0..1 as percent. */
export const pct = (value: number | null | undefined, digits = 1) => (value == null || !Number.isFinite(value) ? '—' : `${(value * 100).toFixed(digits)}%`);
export const signedPct = (value: number | null | undefined, digits = 1) =>
  value == null || !Number.isFinite(value) ? '—' : `${value >= 0 ? '+' : ''}${(value * 100).toFixed(digits)}%`;
export const pp = (value: number | null | undefined) => (value == null ? '—' : `${value >= 0 ? '+' : ''}${value.toFixed(1)} pp`);

export const shortAddress = (value: string) => `${value.slice(0, 4)}…${value.slice(-4)}`;

export function age(from: string | null | undefined, now = Date.now()) {
  if (!from) return '—';
  const minutes = Math.max(0, (now - Date.parse(from)) / 60000);
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.floor(hours)}h ${Math.round(minutes % 60)}m`;
  const days = Math.floor(hours / 24);
  return days < 30 ? `${days}d ${Math.floor(hours % 24)}h` : `${days}d`;
}

export const ago = (from: string | null | undefined, now = Date.now()) => (from ? `${age(from, now)} ago` : '—');

const utcDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const utcShort = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const utcTime = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
export const date = (value: string | number | null | undefined) => (value == null ? '—' : utcDate.format(new Date(value)));
export const day = (value: string | number) => utcShort.format(new Date(value));
export const time = (value: string | number) => utcTime.format(new Date(value));
export const dateTime = (value: string | number) => `${utcShort.format(new Date(value))}, ${utcTime.format(new Date(value))}`;
