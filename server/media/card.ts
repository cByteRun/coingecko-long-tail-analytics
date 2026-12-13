import { plainDeep } from '../../shared/marks.ts';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import { methodology } from '../../shared/methodology.ts';
import { fitPost } from '../../shared/share.ts';
import type { Autopsy, ResearchReport, SurvivalStudy } from '../../shared/types.ts';
import { constants, strongestHits } from '../copy/narratives.ts';
import { join, say, slot, type Slots } from '../copy/render.ts';

type Node = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, ...children: (Node | string | null)[]): Node =>
  ({ type, props: { style: { display: 'flex', ...style }, children: children.filter((child) => child != null) } });

const require = createRequire(import.meta.url);
// Literal paths let the serverless file tracer include all three assets.
const fontFiles = () => [
  [400, require.resolve('@fontsource/inter/files/inter-latin-400-normal.woff')],
  [600, require.resolve('@fontsource/inter/files/inter-latin-600-normal.woff')],
  [800, require.resolve('@fontsource/inter/files/inter-latin-800-normal.woff')],
] as const;
let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 600 | 800; style: 'normal' }[]> | undefined;
const loadFonts = () => (fonts ??= Promise.all(fontFiles().map(async ([weight, path]) => ({
  name: 'Inter', weight, style: 'normal' as const,
  data: await readFile(path),
}))).catch((error) => {
  fonts = undefined;
  throw error;
}));

const format = (value: number | null, kind: 'usd' | 'count' | 'pct' | 'ratio') => {
  if (value == null) return '—';
  if (kind === 'pct') return `${(value * 100).toFixed(1)}%`;
  if (kind === 'ratio') return `${value}/5`;
  const text = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(value);
  return kind === 'usd' ? '$' + text : text;
};

type Card = Pick<ResearchReport, 'title' | 'dek'> & {
  asOf: string | null;
  kpis: { label: string; value: number | null; format: 'usd' | 'count' | 'pct' | 'ratio' }[];
  subtitle?: string;
  caveat?: string;
};

/** Share card for X: 1200×675 PNG with the finding, three numbers and CoinGecko attribution. */
export async function renderCard(input: Card): Promise<Buffer> {
  const report = plainDeep(input);
  const kpis = report.kpis.slice(0, 3).map((kpi) => h('div', {
    flexDirection: 'column', padding: '18px 22px', borderRadius: 14, border: '1px solid #1f5a3f', background: 'rgba(10,40,28,0.85)', flex: 1, minWidth: 0,
  }, h('div', { fontSize: 20, color: '#9fb8ab' }, kpi.label),
  h('div', { fontSize: 40, fontWeight: 800, color: '#f2f7f4', marginTop: 6 }, format(kpi.value, kpi.format))));
  const tree = h('div', {
    width: 1200, height: 675, position: 'relative',
    background: 'linear-gradient(135deg, #04110b 0%, #062417 55%, #0b3a24 100%)', fontFamily: 'Inter', color: '#e9f2ee',
  },
  h('div', { position: 'absolute', top: 56, left: 56, width: 1088, height: 563, flexDirection: 'column', justifyContent: 'space-between' },
  h('div', { justifyContent: 'space-between', alignItems: 'center' },
    h('div', { fontSize: 30, fontWeight: 800, color: '#ffffff' }, 'Token Pulse'),
    h('div', { fontSize: 20, color: '#9fb8ab' }, `${report.subtitle ?? 'Solana Research Brief'}${report.asOf ? ` · ${report.asOf.slice(0, 16).replace('T', ' ')} UTC` : ''}`)),
  h('div', { flexDirection: 'column' },
    h('div', { fontSize: 52, fontWeight: 800, lineHeight: 1.15, color: '#ffffff' }, report.title),
    h('div', { fontSize: 24, color: '#b9cbc2', marginTop: 18, lineHeight: 1.35 }, report.dek)),
  h('div', { flexDirection: 'column', gap: 16 },
    h('div', { gap: 18, width: '100%' }, ...kpis),
    h('div', { justifyContent: 'space-between', gap: 16, fontSize: 18, color: '#aac9b8' },
      h('div', {}, report.caveat ?? say('NOTE_ZOMBIE', 'notice', {}, '') ?? ''),
      h('div', {}, 'Powered by CoinGecko API · coingecko.com/en/api')))));
  const svg = await satori(tree as never, { width: 1200, height: 675, fonts: await loadFonts() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}

export async function tokenShare({ token, exit, meta, snapshotScore }: Autopsy) {
  const ticker = Array.from(token.symbol.trim() || token.mint.slice(0, 8)).slice(0, 18).join('');
  const mint = `${token.mint.slice(0, 6)}…${token.mint.slice(-6)}`;
  const seed = `${token.mint}|${meta.asOf}|card`;
  const signal = token.state === 'Unknown' ? undefined : strongestHits(token.signals)[0];
  const slots: Slots = {
    ...constants,
    ticker: slot.ticker(ticker), state: slot.text(token.state), score: slot.count(token.state === 'Unknown' ? null : snapshotScore),
    level: slot.text(exit.level), share: slot.pct(exit.shareOfReserve), reserve_usd: slot.usd(exit.reserveUsd),
    signal: slot.text(signal?.label.toLowerCase()), as_of: slot.time(meta.asOf),
    reason: slot.text(token.reason ? token.reason.replace(/\.$/, '').replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase()) : null),
  };
  const zombie = token.state === 'Zombie';
  const [finding, exitFinding, evidence] = [zombie ? 'CARD_TOKEN' : 'CARD_STATE', 'CARD_EXIT', zombie ? 'CARD_SIGNAL' : null]
    .map((code) => (code ? say(code, 'card_dek', slots, seed) : null));
  const zombieNote = snapshotScore >= methodology.zombieScore || token.state === 'Zombie' ? say('NOTE_ZOMBIE', 'x_post', {}, seed) : null;
  const post = fitPost([
    { text: finding, required: true }, { text: exitFinding, required: true }, { text: evidence, required: false },
    { text: zombieNote, required: true }, { text: say('SNAPSHOT', 'x_post', slots, seed), required: true },
  ]);
  const png = await renderCard({
    title: `$${ticker} · ${token.state}`,
    dek: join([finding, exitFinding, evidence]),
    asOf: meta.asOf,
    subtitle: `Solana Token Autopsy · ${mint}`,
    kpis: [
      { label: 'Zombie Signals', value: token.state === 'Unknown' ? null : snapshotScore, format: 'ratio' },
      { label: 'Main Pool Reserve', value: exit.reserveUsd, format: 'usd' },
      { label: 'Holder Size / Reserve', value: exit.shareOfReserve, format: 'pct' },
    ],
  });
  return { post, png: png.toString('base64') };
}

export async function survivalShare({ insight, meta }: SurvivalStudy, scope: string[]) {
  const { aliveShare, zombieShare, dormantShare, launches, days } = insight;
  const cohort = scope.length ? `Filtered Solana cohort (${days}d)` : `Solana launch cohort (${days}d)`;
  const seed = `${meta.asOf}|${scope.join(',')}|card`;
  const slots: Slots = {
    cohort: slot.text(cohort), launches: slot.count(launches), alive_share: slot.pct(aliveShare), zombie_share: slot.pct(zombieShare),
    dormant_share: slot.pct(dormantShare), filters: slot.text(scope.join(', ')), as_of: slot.time(meta.asOf),
  };
  const finding = say('CARD_COHORT', 'card_dek', slots, seed);
  const filters = say('CARD_FILTERS', 'card_dek', slots, seed);
  const caveat = say('NOTE_COHORT', 'notice', {}, seed) ?? '';
  const post = fitPost([
    { text: finding, required: true }, { text: say('NOTE_COHORT', 'x_post', {}, seed), required: true },
    { text: filters, required: false }, { text: say('SNAPSHOT', 'x_post', slots, seed), required: true },
  ]);
  const png = await renderCard({
    title: cohort,
    dek: join([finding, filters]),
    asOf: meta.asOf,
    subtitle: 'Survival Study',
    caveat,
    kpis: [
      { label: 'Alive', value: aliveShare, format: 'pct' },
      { label: 'Zombie', value: zombieShare, format: 'pct' },
      { label: 'Dormant', value: dormantShare, format: 'pct' },
    ],
  });
  return { post, png: png.toString('base64') };
}
