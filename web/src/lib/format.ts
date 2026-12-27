// Relative so scripts/check-formats.ts can run this file under Node without the Vite alias.
import { xFooter, xLength, xLimit } from '../../../shared/share.ts';
import { plain } from '../../../shared/marks.ts';
import type { ResearchReport } from '@shared/types';

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const full = new Intl.NumberFormat('en-US');

export { researchPng } from '../../../shared/share.ts';

/** Server lines, the CoinGecko footer and, when it still fits, the page link. The server already fitted the lines. */
export function attributedPost(lines: string[], link: string) {
  const fits = (text: string) => xLength(text) <= xLimit;
  // Marks highlight snapshot values on screen; a post carries plain text.
  const text = [...lines.filter(Boolean).map(plain), xFooter].join('\n');
  const { hostname } = new URL(link);
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(hostname) || hostname.endsWith('.localhost');
  const linked = `${text}\n${link}`;
  return !isLocal && fits(linked) ? linked : text;
}

/** The server builds the research post; editions stored before that carry only `post`. */
export function researchPost(report: ResearchReport, link: string) {
  return attributedPost(report.share?.length ? report.share : [plain(report.post)], link);
}

/** The edition as an X thread: the attributed edition post, then the server's follow-up posts, numbered. */
export function researchThread(report: ResearchReport, link: string) {
  const posts = [researchPost(report, link), ...(report.thread?.slice(1) ?? []).map((lines) => lines.map(plain).join('\n'))];
  return posts.map((post, i) => `${post}\n(${i + 1}/${posts.length})`).join('\n\n---\n\n');
}

/**
 * The edition as a Markdown research brief for Substack or a newsletter: only the server's stored text under fixed section
 * names, with the snapshot time, the methodology link and CoinGecko attribution.
 */
export function researchBrief(report: ResearchReport, link: string) {
  const at = new Date(report.asOf).toISOString().slice(0, 16).replace('T', ' ');
  return [
    `# ${plain(report.title)}`, '', `*${plain(report.dek)}*`, '',
    '## What happened', '', plain(report.whatHappened), '',
    '## Why it matters', '', plain(report.whyItMatters), '',
    ...(report.evidence.length ? ['## Evidence', '', ...report.evidence.map((item) => `- **${plain(item.label)}** ${plain(item.text)}`), ''] : []),
    ...(report.watchCoverage?.text ? ['## Tokens to watch', '', plain(report.watchCoverage.text), ''] : []),
    '## Bottom line', '', plain(report.bottomLine), '',
    '---', '', `Snapshot ${at} UTC · Data: CoinGecko API onchain, Solana · Token Pulse edition: ${link}`,
  ].join('\n');
}

// One formatter per digit count: constructing an Intl.NumberFormat is far slower than using one, and a screen calls
// usd() thousands of times on a full snapshot.
const compactUsd = new Map<number, Intl.NumberFormat>();
const compactFormat = (digits: number) => {
  let format = compactUsd.get(digits);
  if (!format) compactUsd.set(digits, format = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: digits }));
  return format;
};

export const usd = (value: number | null | undefined, digits = 1) => {
  if (value == null || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 1000) return sign + '$' + compactFormat(digits).format(abs);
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
