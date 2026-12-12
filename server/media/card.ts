import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import type { ResearchReport } from '../../shared/types.ts';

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

const format = (value: number | null, kind: 'usd' | 'count' | 'pct') => {
  if (value == null) return '—';
  if (kind === 'pct') return `${(value * 100).toFixed(1)}%`;
  const text = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(value);
  return kind === 'usd' ? '$' + text : text;
};

/** Share card for X: 1200×675 PNG with the finding, three numbers and CoinGecko attribution. */
export async function renderCard(report: ResearchReport): Promise<Buffer> {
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
    h('div', { fontSize: 20, color: '#9fb8ab' }, `Solana Research Brief · ${report.asOf.slice(0, 10)}`)),
  h('div', { flexDirection: 'column' },
    h('div', { fontSize: 52, fontWeight: 800, lineHeight: 1.15, color: '#ffffff' }, report.title),
    h('div', { fontSize: 24, color: '#b9cbc2', marginTop: 18, lineHeight: 1.35 }, report.dek)),
  h('div', { flexDirection: 'column', gap: 16 },
    h('div', { gap: 18, width: '100%' }, ...kpis),
    h('div', { justifyContent: 'space-between', gap: 16, fontSize: 18, color: '#aac9b8' },
      h('div', {}, 'Heuristic · Manipulation is not proven'),
      h('div', {}, 'Powered by CoinGecko API · coingecko.com/en/api')))));
  const svg = await satori(tree as never, { width: 1200, height: 675, fonts: await loadFonts() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}
