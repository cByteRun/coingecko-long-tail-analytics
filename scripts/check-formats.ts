import { plainDeep } from '../shared/marks.ts';
/**
 * One finding, every format: Screener row, Token Autopsy, X draft and PNG card must agree for a token.
 *   node scripts/check-formats.ts <mint> [apiBase]   (default http://127.0.0.1:8787)
 * Prints a Markdown table; exits with 1 when a check fails.
 */
import type { Autopsy, LiveShareCard, Pulse, ScreenerResponse } from '../shared/types.ts';
import { format, slot } from '../server/copy/render.ts';
import { xLength, xLimit } from '../shared/share.ts';
import { attributedPost } from '../web/src/lib/format.ts';

const [mint, base = 'http://127.0.0.1:8787'] = process.argv.slice(2);
if (!mint) throw new Error('Usage: check-formats.ts <mint> [apiBase]');
const get = async <T>(path: string): Promise<T> => {
  const response = await fetch(base + path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json() as Promise<T>;
};

const [list, autopsy, share, pulse] = await Promise.all([
  get<ScreenerResponse>('/api/tokens'), get<Autopsy>(`/api/tokens/${mint}`).then(plainDeep), get<LiveShareCard>(`/api/tokens/${mint}/share`), get<Pulse>('/api/pulse').then(plainDeep),
]);
// Compare plain text: marks only highlight snapshot values on screen.
const row = plainDeep(list.tokens.find((token) => token.mint === mint));
if (!row) throw new Error('Token is not in the latest snapshot.');
const post = share.post.join(' ');
// The text the share dialog opens on X: server lines, CoinGecko footer and a public page link.
const source = new URL(`/autopsy/${mint}`, 'https://tokenpulse.example');
if (autopsy.meta.snapshotId != null) source.searchParams.set('snapshot', String(autopsy.meta.snapshotId));
const draft = attributedPost(share.post, source.href);
const asOf = format(slot.time(autopsy.meta.asOf)!);
const reserve = format(slot.usd(autopsy.exit.reserveUsd)!);
const png = Buffer.from(share.png, 'base64');
const golden = autopsy.watch?.grade === 'Golden';
const grade = autopsy.watch?.grade;
const walletCount = slot.count(autopsy.token.metrics.wallets.h24);
const holderShare = slot.pct(autopsy.exit.shareOfReserve);

const checks: [string, boolean, string][] = [
  ['Same snapshot on every screen', list.meta.asOf === autopsy.meta.asOf && pulse.meta.asOf === autopsy.meta.asOf, `${autopsy.meta.asOf}`],
  ['Same state in Screener, Autopsy and post', row.state === autopsy.token.state && post.includes(`: ${row.state}`), row.state],
  ['Screener reason is the stored state reason', autopsy.token.why === row.why, row.why],
  ['Card uses the signal count that decided the state', autopsy.snapshotScore === row.score && (row.state !== 'Zombie' || post.includes(`${row.score} of 5`)), `snapshot ${row.score}, trade sample ${autopsy.token.score}`],
  ['Post carries the Autopsy watch grade', !grade || post.includes(`· ${grade}.`), grade ?? 'No watch grade'],
  ['Post explains the shared finding', golden
    ? post.includes('Golden') && post.includes(`${row.score} `) && post.includes('Exit High')
      && !!walletCount && post.includes(format(walletCount)) && post.includes('buyers') && post.includes('sellers')
    : grade === 'Clean' ? post.includes(`${row.score} Zombie signals`) && /Golden (gaps?|checks missed)/.test(post)
      : grade === 'Revival' ? post.includes('6h volume rate') || post.includes('Golden checks missed')
        : row.state === 'Zombie' ? post.includes('Zombie signals') : post.includes(row.reason.replace(/\.$/, '').slice(1)), grade ? `${grade} evidence` : row.reason],
  ['Same reserve or holder share in Autopsy and post', autopsy.exit.reserveUsd == null || post.includes(reserve)
    || (!!grade && (holderShare ? post.includes(format(holderShare)) : autopsy.exit.level === 'Unknown')), reserve],
  ['Same Exit level in Autopsy and post', post.includes(`Exit Capacity ${autopsy.exit.level}`) || (!!grade && post.includes(`Holder ${autopsy.exit.level}`)), autopsy.exit.level],
  ['Exit text is an estimate by reserve', autopsy.exit.level === 'Unknown' || (/estimate by reserve/i.test(autopsy.exit.text) && /estimate by reserve/i.test(post)), ''],
  ['Zombie evidence and heuristic count', row.state !== 'Zombie' || (/heuristic signals/i.test(post) && autopsy.token.signals.filter((signal) => signal.hit).length === autopsy.snapshotScore), ''],
  ['X draft keeps every server line', share.post.every((line) => draft.includes(line)), ''],
  ['X draft credits CoinGecko with the snapshot time', draft.includes('Powered by CoinGecko API') && draft.includes(`Snapshot ${asOf}`), asOf],
  ['X draft fits one post with the page link', xLength(draft) <= xLimit && draft.includes('https://tokenpulse.example'), `${xLength(draft)} of ${xLimit}`],
  ['Post reads on its own: ticker, network, state', post.includes('$') && post.includes('(Solana)'), share.post[0] ?? ''],
  ['PNG renders', png.subarray(1, 4).toString() === 'PNG' && png.length > 10000, `${Math.round(png.length / 1024)} KB`],
  ['Transition reason on Market Pulse equals the stored reason', !pulse.transitions.some((move) => move.mint === mint) || pulse.transitions.some((move) => move.mint === mint && move.reason === row.why), ''],
];

console.log(`| Check | Result | Value |\n| --- | --- | --- |`);
for (const [name, ok, value] of checks) console.log(`| ${name} | ${ok ? 'pass' : '**fail**'} | ${value.replace(/\|/g, '/')} |`);
console.log(`\nX draft (${xLength(draft)} of ${xLimit}):\n${draft}`);
process.exit(checks.every(([, ok]) => ok) ? 0 : 1);
