import { plain, segments } from '../../shared/marks.ts';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import { methodology, states } from '../../shared/methodology.ts';
import { walletMapSide } from '../../shared/participants.ts';
import { fitPost, fitsPost, marketShareTopics, researchShareTopics, tokenShareTopics, xLength, xLimit, type MarketShareTopic, type ResearchShareTopic, type TokenShareTopic } from '../../shared/share.ts';
import type { Autopsy, FlowRow, HeatKey, LineKind, LiquidityMap, Meta, Pulse, ResearchReport, State, SurvivalStudy, TokenRow, WatchGrade, WhoGroup } from '../../shared/types.ts';
import { dexMapReading, mapJitter, type DexMapRow } from '../../shared/dex-map.ts';
import { peerSpan } from '../../shared/peer-map.ts';
import { venueReserveMoves } from '../../shared/market-flow.ts';
import { constants, goldenSlots, rates, strongestHits } from '../copy/narratives.ts';
import { say, slot, type Slots } from '../copy/render.ts';
import { coverIcon } from '../icons.ts';
import { probeExit } from '../exit.ts';

type Node = { type: string; props: Record<string, unknown> };
type RenderedCard = { headline: string; dek: string | null; state: string; post: string[]; png: string };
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
  if (kind === 'pct') return `${(value * 100).toFixed(value < 0.1 ? 1 : 0)}%`;
  if (kind === 'ratio') return `${value}/5`;
  const text = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(value);
  return kind === 'usd' ? '$' + text : text;
};

/** Lifecycle colours, the same hues as the app. */
const stateHue: Record<State, string> = {
  Golden: '#ffe07a', Alive: '#14f195', Declining: '#f5b82e', Zombie: '#ff5d6c', Dormant: '#9b7bf0', Reviving: '#38bdf8', Unknown: '#8e90a0',
};
const ink = { text: '#f3f5f9', soft: '#c3c7d4', muted: '#8d93a5', line: '#2a2d3d', panel: 'rgba(22,24,36,0.82)' };
const gradeHue: Record<WatchGrade, string> = { Golden: stateHue.Golden, Clean: stateHue.Alive, Revival: stateHue.Reviving };
const mark = { background: 'linear-gradient(180deg, transparent 58%, rgba(20,241,149,0.34) 58%, rgba(20,241,149,0.34) 94%, transparent 94%)', color: '#ffffff', fontWeight: 800 };

/**
 * Generated text with its snapshot values highlighted, as on screen. Satori has no inline layout,
 * so the text is laid out word by word in a wrapping row; a marked value stays one unbroken piece.
 */
function rich(text: string | null | undefined, style: Record<string, unknown>): Node | null {
  if (!text) return null;
  const size = Number(style.fontSize ?? 20);
  const pieces: Node[] = [];
  for (const part of segments(text)) {
    if (part.marked) {
      pieces.push(h('div', { ...mark, marginRight: size * 0.26, padding: '0 2px' }, part.text.trim()));
      continue;
    }
    for (const word of part.text.split(/\s+/).filter(Boolean)) {
      // Punctuation right after a value sticks to it instead of opening a gap.
      if (/^[.,;:)%]/.test(word) && pieces.length) {
        const last = pieces[pieces.length - 1];
        (last.props.style as Record<string, unknown>).marginRight = 0;
        pieces.push(h('div', { marginRight: size * 0.26 }, word));
      } else pieces.push(h('div', { marginRight: size * 0.26 }, word));
    }
  }
  return h('div', { flexWrap: 'wrap', alignItems: 'baseline', rowGap: Math.round(size * 0.18), ...style }, ...pieces);
}

const pill = (state: State, size = 22) => h('div', {
  alignItems: 'center', gap: 8, padding: '6px 14px', borderRadius: 999, fontSize: size, fontWeight: 700,
  color: stateHue[state], border: `2px solid ${stateHue[state]}88`, background: `${stateHue[state]}1f`,
}, h('div', { width: 10, height: 10, borderRadius: 10, background: stateHue[state] }), state);

const gradePill = (grade: WatchGrade, size = 19) => h('div', {
  alignItems: 'center', gap: 8, padding: '5px 12px', borderRadius: 8, fontSize: size, fontWeight: 800,
  color: gradeHue[grade], border: `1px solid ${gradeHue[grade]}99`, background: `${gradeHue[grade]}24`, flexShrink: 0,
}, h('div', { width: size * 0.42, height: size * 0.42, background: gradeHue[grade], transform: 'rotate(45deg)' }), grade);

/** A chevron drawn as a shape: the bundled Latin font has no arrow glyph. */
const chevron = () => h('div', { width: 14, height: 14, borderTop: `3px solid ${ink.muted}`, borderRight: `3px solid ${ink.muted}`, transform: 'rotate(45deg)', margin: '0 6px' });

type Column =
  | { title: string; lines: (string | { text: string; kind: LineKind })[]; maxLines?: number }
  | { title: string; checks: { text: string; met: boolean }[]; grade: WatchGrade }
  | { title: string; pairs: { label: string; before: string; after: string }[] }
  | { title: string; meter: { value: number | null; text: string | null; zones: { to: number; label: string; color: string }[] } }
  | { title: string; stack: { label: string; value: number | null; color: string; detail?: string }[] }
  | { title: string; kpis: { label: string; value: string; change?: string | null; up?: boolean | null }[] }
  | { title: string; barHeight?: number; bars: { label: string; value: number; text: string; color: string }[] }
  | { title: string; sequence: State[]; from: string; to: string }
  | { title: string; plot: { x: number; y: number; radius: number; color: string; focus?: boolean }[]; scale: string; range: string; labels?: string[] }
  | { title: string; dex: NonNullable<ReturnType<typeof dexMapReading>> }
  | { title: string; divergence: { label: string; detail: string; value: number; text: string }[] }
  | { title: string; tracks: { label: string; detail: string; segments: { count: number; color: string }[] }[]; legend: { label: string; color: string }[] }
  | { title: string; heat: { label: string; fired: boolean | null }[] }
  | { title: string; timeline: { t: number; value: number }[]; tone: string }
  | { title: string; ageTable: NonNullable<ResearchReport['launchpadAges']> }
  | { title: string; tokens: { symbol: string; state: State; grade?: WatchGrade }[] };

type CoverHook = 'TOKEN' | 'MOVE' | 'SNAPSHOT' | 'MOVE_METRICS' | 'MOVE_TRADING' | 'WALLETS' | 'LIQUIDITY' | 'OUTCOME' | 'DURABILITY' | 'DEPTH' | 'CATEGORY' | 'GOLDEN' | 'HOT' | 'LEADERS' | 'VENUES' | 'TRACK' | 'CONFIRM' | 'DEX_MAP' | 'COHORT' | 'AGE' | 'EDITION' | 'ZOMBIE' | 'TREND' | 'COHORTS';
type Portrait = { mint: string; symbol: string; image: string | null; state: State };

const tokenHooks: Record<TokenShareTopic, CoverHook> = {
  'snapshot': 'SNAPSHOT',
  'move-metrics': 'MOVE_METRICS',
  'move-trading': 'MOVE_TRADING',
  'wallets': 'WALLETS',
  'liquidity': 'LIQUIDITY',
  'outcome': 'OUTCOME',
  'durability': 'DURABILITY',
  'depth': 'DEPTH',
  'category': 'CATEGORY',
  'golden': 'GOLDEN',
};

const marketHooks: Record<Exclude<MarketShareTopic, 'confirm'>, CoverHook> = {
  'hot': 'HOT',
  'leaders': 'LEADERS',
  'venues': 'VENUES',
  'track': 'TRACK',
};

const researchHooks: Record<ResearchShareTopic, CoverHook> = {
  'zombie': 'ZOMBIE',
  'trend': 'TREND',
  'cohorts': 'COHORTS',
};

interface CardModel {
  /** Interface label of the screen the card comes from. */
  label: string;
  asOf: string | null;
  hook: CoverHook;
  portraits?: Portrait[];
  focus?: { value: string; label: string };
  moveAt?: string;
  subject?: { title: string; sub?: string | null };
  grade?: WatchGrade;
  state?: { from?: State | null; to: State } | null;
  /** Generated finding, with marks. */
  headline: string;
  dek?: string | null;
  columns: Column[];
  notices: (string | null)[];
}

function column(item: Column): Node {
  const body: (Node | null)[] = [];
  if ('checks' in item) {
    item.checks.forEach((check) => {
      const color = check.met ? gradeHue[item.grade] : '#f5ae74';
      body.push(h('div', { gap: 10, alignItems: 'flex-start' },
        h('div', { flexShrink: 0, padding: '2px 5px', borderRadius: 4, minWidth: 43, justifyContent: 'center',
          color, background: `${color}20`, fontWeight: 800, fontSize: 12 }, check.met ? 'MET' : 'GAP'),
        rich(check.text, { fontSize: 17, color: ink.soft, lineHeight: 1.25, flex: 1 })));
    });
  } else if ('lines' in item) {
    item.lines.slice(0, item.maxLines ?? 3).forEach((line) => {
      // A caveat reads quieter than a finding, as on screen: hollow bullet, muted text.
      const { text, kind } = typeof line === 'string' ? { text: line, kind: 'finding' as LineKind } : line;
      const caveat = kind === 'caveat';
      body.push(h('div', { gap: 10, alignItems: 'flex-start' },
        h('div', { width: 9, height: 9, borderRadius: 9, marginTop: 9, flexShrink: 0, ...(caveat ? { border: `2px solid ${ink.muted}` } : { background: '#14f195' }) }),
        rich(text, { fontSize: caveat ? 17 : 19, color: caveat ? ink.muted : ink.soft, lineHeight: 1.3, flex: 1 })));
    });
  } else if ('pairs' in item) {
    item.pairs.slice(0, 3).forEach((pair) => body.push(h('div', { flexDirection: 'column', gap: 2 },
      h('div', { fontSize: 15, color: ink.muted, textTransform: 'uppercase', letterSpacing: 1 }, pair.label),
      h('div', { alignItems: 'center', fontSize: 22, fontWeight: 700, color: ink.soft },
        h('div', { color: ink.muted }, pair.before), chevron(), h('div', { ...mark, padding: '0 3px' }, pair.after)))));
  } else if ('meter' in item) {
    const { value, text, zones } = item.meter;
    const max = Math.max(zones[zones.length - 1].to, (value ?? 0) * 1.15);
    // The last band has no upper cutoff. Extend it to the end of the plotted scale.
    const widths = zones.map((zone, index) => {
      const start = index === 0 ? 0 : zones[index - 1].to;
      const end = index === zones.length - 1 ? max : zone.to;
      return `${(end - start) / max * 100}%`;
    });
    body.push(h('div', { alignItems: 'baseline', gap: 10 },
      h('div', { fontSize: 54, fontWeight: 800, color: ink.text, lineHeight: 1 }, value == null ? '—' : format(value, 'pct')),
      h('div', { fontSize: 16, color: ink.muted }, 'of the pool reserve')));
    body.push(h('div', { width: '100%', height: 14, borderRadius: 8, overflow: 'hidden', position: 'relative', marginTop: 4 },
      ...zones.map((zone, index) => h('div', { width: widths[index], height: 14, background: zone.color })),
      value == null ? null : h('div', { position: 'absolute', top: 0, left: `${Math.min(98, (value / max) * 100)}%`, width: 5, height: 14, background: '#ffffff', borderRadius: 3 })));
    body.push(h('div', { width: '100%', fontSize: 13, color: ink.muted },
      ...zones.map((zone, index) => h('div', { width: widths[index] }, zone.label))));
    body.push(rich(text, { fontSize: 17, color: ink.soft, lineHeight: 1.3 }));
  } else if ('stack' in item) {
    body.push(h('div', { width: '100%', height: 22, borderRadius: 8, overflow: 'hidden' },
      ...item.stack.filter((part) => (part.value ?? 0) > 0).map((part) => h('div', { width: `${(part.value ?? 0) * 100}%`, height: 22, background: part.color }))));
    item.stack.forEach((part) => body.push(h('div', { justifyContent: 'space-between', alignItems: 'center', fontSize: 17, color: ink.soft },
      h('div', { alignItems: 'center', gap: 10 }, h('div', { width: 12, height: 12, borderRadius: 3, background: part.color }), part.label),
      h('div', { fontWeight: 800, color: ink.text }, part.detail ?? (part.value == null ? '—' : format(part.value, 'pct'))))));
  } else if ('kpis' in item) {
    item.kpis.slice(0, 3).forEach((kpi) => body.push(h('div', { justifyContent: 'space-between', alignItems: 'baseline' },
      h('div', { fontSize: 17, color: ink.muted }, kpi.label),
      h('div', { alignItems: 'baseline', gap: 10 },
        h('div', { fontSize: 26, fontWeight: 800, color: ink.text }, kpi.value),
        kpi.change ? h('div', { fontSize: 16, fontWeight: 700, color: kpi.up == null ? ink.muted : kpi.up ? '#14f195' : '#ff5d6c' }, kpi.change) : null))));
  } else if ('timeline' in item) {
    const w = 480, height = 142;
    const first = item.timeline[0], last = item.timeline.at(-1)!;
    const values = item.timeline.map((point) => point.value);
    const min = Math.min(...values), max = Math.max(...values);
    const points = item.timeline.map((point) => `${4 + (point.t - first.t) / (last.t - first.t || 1) * (w - 8)},${max === min ? height / 2 : 8 + (max - point.value) / (max - min) * (height - 16)}`).join(' ');
    body.push(h('div', { justifyContent: 'space-between', alignItems: 'baseline' },
      h('span', { fontSize: 17, color: ink.soft }, format(first.value, 'usd')),
      h('span', { fontSize: 26, fontWeight: 800, color: item.tone }, format(last.value, 'usd'))));
    body.push({ type: 'svg', props: { width: '100%', height, viewBox: `0 0 ${w} ${height}`, preserveAspectRatio: 'none', children: [
      { type: 'rect', props: { width: w, height, rx: 8, fill: '#0b0d16' } },
      { type: 'line', props: { x1: 4, x2: w - 4, y1: height / 2, y2: height / 2, stroke: ink.line } },
      { type: 'polyline', props: { points, fill: 'none', stroke: item.tone, strokeWidth: 3 } },
    ] } });
    body.push(h('div', { justifyContent: 'space-between', fontSize: 14, color: ink.soft },
      h('span', {}, new Date(first.t).toISOString().slice(5, 10)), h('span', {}, new Date(last.t).toISOString().slice(5, 10))));
  } else if ('ageTable' in item) {
    const cell = (text: string, color = ink.soft, bold = false) => h('div', { flex: 1, minWidth: 0, color, fontWeight: bold ? 800 : 400 }, text);
    body.push(h('div', { gap: 8, fontSize: 14 }, cell('Launchpad'), ...item.ageTable[0].ages.map((age) => cell(`${age.days}+ days`))));
    item.ageTable.forEach((pad) => body.push(h('div', { gap: 8, padding: '9px 8px', borderRadius: 6, background: '#0b0d16', fontSize: 18 },
      cell(pad.name, ink.text, true), ...pad.ages.map((age) => cell(age.enough ? `${age.active} of ${age.n} · ${format(age.active / age.n, 'pct')}` : `n=${age.n} · too few`,
        age.enough ? stateHue.Alive : ink.muted, age.enough)))));
  } else if ('heat' in item) {
    item.heat.forEach((signal) => body.push(h('div', { justifyContent: 'space-between', gap: 6, fontSize: 17 },
      h('span', { color: ink.soft }, signal.label),
      h('span', { color: signal.fired ? stateHue.Alive : ink.muted, fontWeight: 800 }, signal.fired ? 'FIRED' : signal.fired === null ? 'Not read' : 'Below cutoff'))));
  } else if ('divergence' in item) {
    const scale = Math.max(1, ...item.divergence.map((row) => Math.abs(row.value)));
    item.divergence.forEach((row) => {
      const width = Math.abs(row.value) / scale * 50;
      body.push(h('div', { alignItems: 'center', gap: 16, height: 33 },
        h('div', { width: 220, flexDirection: 'column' }, h('span', { fontSize: 17, fontWeight: 800 }, row.label), h('span', { fontSize: 13, color: ink.soft }, row.detail)),
        h('div', { flex: 1, height: 12, position: 'relative', background: ink.line, borderRadius: 6 },
          h('div', { position: 'absolute', left: '50%', width: 1, height: 12, background: ink.soft }),
          h('div', { position: 'absolute', left: `${row.value < 0 ? 50 - width : 50}%`, width: `${width}%`, height: 12, borderRadius: 6, background: colorFlow(row.value) })),
        h('div', { width: 125, justifyContent: 'flex-end', fontSize: 18, fontWeight: 800, color: colorFlow(row.value) }, row.text)));
    });
  } else if ('tracks' in item) {
    item.tracks.forEach((row) => {
      const total = row.segments.reduce((sum, part) => sum + part.count, 0);
      body.push(h('div', { gap: 8, flexDirection: 'column' },
        h('div', { justifyContent: 'space-between', gap: 8, fontSize: 16 }, h('span', {}, row.label), h('span', { color: ink.soft }, row.detail)),
        h('div', { height: 12, background: ink.line, borderRadius: 6, overflow: 'hidden' },
          ...row.segments.filter((part) => part.count > 0).map((part) => h('div', { width: `${part.count / total * 100}%`, background: part.color })))));
    });
    body.push(h('div', { gap: 12, flexWrap: 'wrap', fontSize: 13 }, ...item.legend.map((part) => h('span', { color: part.color }, part.label))));
  } else if ('bars' in item) {
    const max = Math.max(...item.bars.map((bar) => Math.abs(bar.value)), 1);
    item.bars.forEach((bar) => body.push(h('div', { flexDirection: 'column', gap: 5 },
      h('div', { justifyContent: 'space-between', gap: 6, fontSize: 17 }, h('div', { color: ink.soft }, bar.label), h('div', { fontWeight: 800 }, bar.text)),
      h('div', { height: item.barHeight ?? 8, borderRadius: 4, background: ink.line },
        h('div', { width: `${Math.abs(bar.value) / max * 100}%`, height: item.barHeight ?? 8, borderRadius: 4, background: bar.color })))));
  } else if ('sequence' in item) {
    body.push(h('div', { gap: 4, height: 32 }, ...item.sequence.map((state) =>
      h('div', { flex: 1, borderRadius: 3, background: stateHue[state] }))));
    body.push(h('div', { justifyContent: 'space-between', fontSize: 14, color: ink.soft }, h('span', {}, item.from), h('span', {}, item.to)));
  } else if ('plot' in item) {
    const even = methodology.traders.evenShare * 90 / 1.1;
    body.push(h('div', { justifyContent: 'space-between', fontSize: 14, color: ink.soft }, h('span', {}, item.scale), h('span', {}, item.range)));
    body.push(h('div', { height: 166, background: '#0b0d16', borderRadius: 8, position: 'relative' },
      item.labels ? null : h('div', { position: 'absolute', left: `${50 - even / 2}%`, width: `${even}%`, height: 166, background: '#b99bff22' }),
      h('div', { position: 'absolute', left: '50%', width: 1, height: 166, background: ink.line }),
      ...item.plot.map(({ x, y, radius, color, focus }) => h('div', {
        position: 'absolute', left: `${5 + x * 90}%`, top: `${10 + (1 - y) * 80}%`, width: radius * 2,
        height: radius * 2, marginLeft: -radius, marginTop: -radius, borderRadius: radius,
        background: `${color}80`, border: focus ? '3px solid #ffffff' : `1px solid ${color}`,
      }))));
    body.push(h('div', { justifyContent: 'space-between', fontSize: 14, color: ink.soft }, ...(item.labels ?? ['Sold only', 'Even net', 'Bought only']).map((label) => h('span', {}, label))));
  } else if ('dex' in item) {
    const { lanes, min, max } = item.dex;
    const axis = (reserve: number) => 2 + 96 * (Math.log10(reserve) - min) / (max - min || 1);
    const cell = (label: string, width: number, color = ink.soft) => h('div', { width, justifyContent: width === 150 ? 'flex-start' : 'flex-end', color }, label);
    body.push(h('div', { alignItems: 'center', fontSize: 13 },
      cell('DEX · tokens', 150), h('div', { flex: 1, justifyContent: 'space-between', color: ink.muted },
        h('span', {}, 10 ** min < 0.01 ? '<$0.01' : format(10 ** min, 'usd')), h('span', {}, 'Main pool reserve · log scale'), h('span', {}, format(10 ** max, 'usd'))),
      cell('Reserve', 120), cell(`~${methodology.liquidityFlow.hours}h net · read twice`, 200)));
    for (const lane of lanes) {
      const { flow } = lane;
      const volume = Math.max(1, ...lane.list.map((row) => row.metrics.volume.h24 ?? 0));
      body.push(h('div', { alignItems: 'center', fontSize: 16, height: 30, borderBottom: `1px solid ${ink.line}` },
        cell(`${lane.name} · ${lane.list.length}`, 150),
        h('div', { flex: 1, height: 24, position: 'relative', background: '#0b0d16' }, ...lane.list.map((row) => {
          const size = 3 + 7 * Math.sqrt((row.metrics.volume.h24 ?? 0) / volume);
          return h('div', { position: 'absolute', left: `${axis(row.metrics.reserveUsd!)}%`, top: 3 + 12 * mapJitter(row.mint),
            width: size, height: size, borderRadius: size, background: `${stateHue[row.state]}88` });
        })),
        cell(format(lane.reserve, 'usd'), 120, ink.text),
        cell(flow.read ? `${flow.net > 0 ? '+' : flow.net < 0 ? '−' : ''}${format(Math.abs(flow.net), 'usd')} · ${flow.read} pools` : 'No paired read', 200, flow.read ? colorFlow(flow.net) : ink.muted)));
    }
    body.push(h('div', { gap: 14, fontSize: 13 }, ...states.map((state) => h('span', { color: stateHue[state] }, state))));
  } else {
    item.tokens.slice(0, 4).forEach((token) => body.push(h('div', { justifyContent: 'space-between', alignItems: 'center' },
      h('div', { fontSize: 19, fontWeight: 700, color: ink.text, minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap' }, token.symbol),
      h('div', { alignItems: 'center', gap: 5, flexShrink: 0 },
        token.grade ? gradePill(token.grade, 12) : null,
        pill(token.state, 13)))));
  }
  return h('div', {
    flexDirection: 'column', gap: 'dex' in item ? 3 : 8, flex: 1, minWidth: 0, padding: '12px 16px', borderRadius: 10,
    border: `1px solid ${'checks' in item ? gradeHue[item.grade] + '66' : ink.line}`, background: ink.panel,
  }, h('div', { fontSize: 14, fontWeight: 700, color: 'checks' in item ? gradeHue[item.grade] : '#7ff5c1', letterSpacing: 2, textTransform: 'uppercase' }, item.title), ...body);
}

/** The pulse mark from web/public/token-pulse.svg, drawn at cover scale. */
function pulseMark(color: string, width: number, height: number) {
  return { type: 'svg', props: { width, height, viewBox: '0 0 36 36', children: [
    { type: 'path', props: { d: 'M5 20h6l4-11 5 17 4-10 3 4h4', fill: 'none',
      stroke: color, strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' } },
  ] } };
}

/** Token identity uses the color of its recorded state and the stored artwork when available. */
function portrait(token: Portrait, uri: string | null, size: number) {
  const color = stateHue[token.state];
  const symbol = topicTicker(token.symbol, token.mint.slice(0, 6));
  const initials = (symbol.replace(/[^A-Z0-9]/g, '') || token.mint).slice(0, 2).toUpperCase();
  return h('div', { flexDirection: 'column', alignItems: 'center', gap: 9 },
    h('div', { width: size, height: size, borderRadius: size, border: `3px solid ${color}`,
      alignItems: 'center', justifyContent: 'center', overflow: 'hidden', background: `linear-gradient(140deg, ${color}35, #151827)`,
      boxShadow: `0 0 24px ${color}55` },
      uri ? { type: 'img', props: { src: uri, style: { width: size - 6, height: size - 6, objectFit: 'cover' } } }
        : h('div', { fontSize: size * 0.38, fontWeight: 800, color: ink.text }, initials)),
    h('div', { fontSize: 15, fontWeight: 800, color }, `$${symbol}`));
}

const motifPaths = {
  flow: ['M9 13h28m-7-7 7 7-7 7', 'M39 34H11m7-7-7 7 7 7'],
  trace: ['M8 36h32M10 30l9-9 8 5 12-15', 'M32 11h7v7'],
  cohort: ['M9 37V24h7v13zM21 37V17h7v20zM33 37V10h7v27z'],
  signals: ['M24 7 41 17v14L24 41 7 31V17z', 'M24 14v12m0 6v2'],
};

function coverMotif(hook: CoverHook, accent: string): Node {
  const motif = hook === 'ZOMBIE' ? 'signals'
    : hook === 'COHORT' || hook === 'AGE' || hook === 'COHORTS' || hook === 'DEX_MAP' ? 'cohort'
      : hook === 'VENUES' || hook === 'TREND' || hook === 'TRACK' ? 'flow' : 'trace';
  return { type: 'svg', props: { width: 112, height: 112, viewBox: '0 0 48 48',
    children: motifPaths[motif].map((d) => ({ type: 'path', props: {
      d, fill: 'none', stroke: accent, strokeWidth: 2.3, strokeLinecap: 'round', strokeLinejoin: 'round',
    } })) } };
}

/** One benefit-led question, one visual subject and the scoped reading below it. */
async function renderModel(model: CardModel): Promise<Buffer> {
  const accent = model.state ? stateHue[model.state.to] : model.portraits?.[0] ? stateHue[model.portraits[0].state]
    : model.hook === 'ZOMBIE' ? stateHue.Zombie : model.hook === 'COHORT' || model.hook === 'AGE' || model.hook === 'COHORTS'
      ? '#b99bff' : '#14f195';
  const time = model.asOf ? `${windowTime(model.asOf)} UTC` : null;
  const moveTime = model.moveAt && model.moveAt !== model.asOf ? `Move · ${windowTime(model.moveAt)} UTC` : null;
  const hook = say(`COVER_${model.hook}`, 'card_dek', {}, model.hook) ?? model.label;
  const tokens = model.portraits?.slice(0, 2) ?? [];
  const images = await Promise.all(tokens.map((token) => coverIcon(token.image)));
  const render = async (sources: (string | null)[]) => {
    const tree = h('div', { width: 1200, height: 675, position: 'relative', overflow: 'hidden', fontFamily: 'Inter',
      color: ink.text, background: 'linear-gradient(125deg, #080b12 28%, #111527 77%, #151226 100%)' },
      h('div', { position: 'absolute', top: 0, left: 0, width: 1200, height: 6,
        background: `linear-gradient(90deg, #9945ff, ${accent})` }),
      h('div', { position: 'absolute', top: 23, left: 48, width: 1104, height: 629, flexDirection: 'column', gap: 8 },
        h('div', { alignItems: 'center', gap: 10, fontWeight: 800 },
          pulseMark(accent, 34, 34),
          h('div', { fontSize: 21 }, 'TOKEN PULSE'),
          h('div', { width: 1, height: 16, background: ink.line }),
          h('div', { fontSize: 16, letterSpacing: 1.5, color: ink.soft }, 'SOLANA LONG TAIL'),
          time ? h('div', { marginLeft: 'auto', fontSize: 16, fontWeight: 600, color: ink.soft }, time) : null),
        h('div', { position: 'relative', alignItems: 'center', gap: 16 },
          h('div', { flex: 1, minWidth: 0, flexDirection: 'column', gap: 8 },
            h('div', { alignItems: 'center', flexWrap: 'wrap', gap: 9 },
              h('div', { color: accent, fontSize: 15, fontWeight: 800, letterSpacing: 1.4, textTransform: 'uppercase' }, model.label),
              model.subject ? h('div', { fontSize: 16, fontWeight: 700 }, model.subject.title) : null,
              model.state?.from && model.state.from !== model.state.to ? pill(model.state.from, 14) : null,
              model.state?.from && model.state.from !== model.state.to ? chevron() : null,
              model.state ? pill(model.state.to, 14) : null,
              model.grade ? gradePill(model.grade, 14) : null),
            h('div', { fontSize: hook.length > 32 ? 53 : 62, fontWeight: 800, lineHeight: 1.01, letterSpacing: -1.9 }, hook),
            rich(model.headline, { fontSize: 20, fontWeight: 600, lineHeight: 1.14, rowGap: 1, color: ink.text }),
            rich(model.dek, { fontSize: 16, color: ink.soft, lineHeight: 1.15, rowGap: 1 }),
            moveTime || model.subject?.sub ? h('div', { fontSize: 14, color: ink.soft },
              [moveTime, model.subject?.sub].filter(Boolean).join(' · ')) : null),
          h('div', { width: 226, height: 160, flexShrink: 0, gap: 12, alignItems: 'center', justifyContent: 'center',
            background: `radial-gradient(ellipse at center, ${accent}29 0%, transparent 72%)` },
            ...[125, 158].map((size) => h('div', { position: 'absolute', width: size, height: size,
              borderRadius: size, border: `1px solid ${accent}38` })),
            ...(tokens.length ? tokens.map((token, index) => portrait(
              model.state ? { ...token, state: model.state.to } : token, sources[index] ?? null, tokens.length === 2 ? 92 : 138,
            )) : [model.focus ? h('div', { flexDirection: 'column', alignItems: 'center', gap: 2 },
              h('div', { fontSize: model.focus.value.length > 9 ? 35 : 48, fontWeight: 800, color: accent }, model.focus.value),
              h('div', { fontSize: 15, fontWeight: 700, color: ink.soft }, model.focus.label))
              : coverMotif(model.hook, accent)]))),
        h('div', { gap: 12, marginTop: 'auto', flexShrink: 0 }, ...model.columns.slice(0, 3).map(column)),
        h('div', { justifyContent: 'space-between', alignItems: 'center', flexShrink: 0, fontSize: 15, color: ink.soft, gap: 16 },
          h('div', { flex: 1, minWidth: 0 }, model.notices.filter((note): note is string => !!note).join(' · ')),
          h('div', { color: ink.text, fontWeight: 600, flexShrink: 0 }, 'Powered by CoinGecko API · coingecko.com/en/api'))));
    const svg = await satori(tree as never, { width: 1200, height: 675, fonts: await loadFonts() });
    return new Resvg(svg).render().asPng();
  };
  try {
    return await render(images);
  } catch (error) {
    if (!images.some(Boolean)) throw error;
    return render([]);
  }
}

const exitZones = () => [
  { to: methodology.exit.high, label: 'High', color: '#14f19599' },
  { to: methodology.exit.medium, label: 'Medium', color: '#f5b82e99' },
  { to: Math.max(methodology.exit.medium * 1.6, 0.5), label: 'Low', color: '#ff5d6c99' },
];
const lowerFirst = (text: string) => text.replace(/^([⁣]?)([A-Z])(?=[a-z])/, (_, open: string, letter: string) => open + letter.toLowerCase());
const strip = (text: string | null | undefined) => (text ? text.replace(/\.\s*$/, '') : null);
/** The first sentence of a stored reason, for a post that cannot hold all of it. */
const firstSentence = (text: string | null | undefined) => (text ? text.split(/(?<=\.)\s+(?=[A-Z\u2063])/)[0] : null);
/** The main clause of the first sentence, before a comma or semicolon: the rule's metric and its value. */
const firstClause = (text: string | null | undefined) => (text ? firstSentence(text)!.split(/[,;]\s/)[0] : null);

/**
 * What a token share says, before it is drawn. docs/SHARING.md#share-card-and-x-draft.
 *
 * A share is a finding with its evidence. With a move in focus (the move a link pins, else the last move into the state
 * read here) the finding is the move as recorded: its direction and time, the rule reason stored with it and the metric
 * pairs before and at it, what State Durability saw after it, and what changed in the market around it. Nothing on a
 * move share is read from a later snapshot's metrics. Without a move the finding is the state, its grade or its signals.
 * Exit Capacity is supporting context on both: the holder estimate, else the reference position, never an empty meter.
 */
export function tokenShareModel({ token, exit, meta, snapshotScore, lastMove, watch, durability, pin, questions, liquidityFlow }: Autopsy) {
  const moved = pin?.move ?? (lastMove && lastMove.to === token.state ? lastMove : null);
  const past = !!moved && moved.to !== token.state;
  const after = pin?.newer[0] ?? null;
  const shownState = moved?.to ?? token.state;
  const grade = past ? undefined : watch?.grade ?? undefined;
  const golden = grade === 'Golden';
  const ticker = Array.from(token.symbol.trim() || token.mint.slice(0, 8)).slice(0, 18).join('');
  const mint = `${token.mint.slice(0, 4)}…${token.mint.slice(-4)}`;
  const seed = `${token.mint}|${meta.asOf}|card`;
  // The move recorded at the snapshot viewed carries that snapshot's signal count; an earlier move keeps its own reason only.
  const atSnapshot = !!moved && !!meta.asOf && Date.parse(moved.at) === Date.parse(meta.asOf);
  const zombie = moved ? moved.to === 'Zombie' : token.state === 'Zombie';
  const hits = moved || token.state === 'Unknown' ? [] : strongestHits(token.signals);
  const reason = moved ? moved.reason : token.reason;
  const { rateRatio, walletShare, quietEarlier } = rates(token.metrics);
  const gaps = watch?.checks.filter((check) => !check.met) ?? [];
  const gapNames = gaps.map((check) => say(`WATCH_CHECK_${check.key.toUpperCase()}`, 'watch_condition', {}, seed))
    .filter((name): name is string => !!name).map(lowerFirst);
  const probe = probeExit(exit.reserveUsd);
  // How the move did after it, from State Durability, only when its run is the move's own run.
  const run = moved && !after && durability?.move && Date.parse(durability.move.at) === Date.parse(moved.at) ? durability : null;
  const slots: Slots = {
    ...constants,
    ticker: slot.ticker(ticker), state: slot.text(shownState),
    score: slot.count(token.state === 'Unknown' || (moved && !atSnapshot) ? null : snapshotScore),
    level: slot.text(exit.level), share: slot.pct(exit.shareOfReserve), reserve_usd: slot.usd(exit.reserveUsd),
    probe_level: slot.text(probe.level === 'Unknown' ? null : probe.level), probe_share: slot.pct(probe.share),
    signal: slot.text(hits[0]?.label.toLowerCase()), as_of: slot.time(meta.asOf),
    from_state: slot.text(moved?.from), moved_at: slot.time(moved?.at),
    reason: slot.text(strip(reason)),
    n: slot.count(pin?.newer.length), next_from: slot.text(after?.from), next_to: slot.text(after?.to), next_at: slot.time(after?.at),
    grade: slot.text(grade), gaps: slot.text(gapNames.join(', ')), missed: slot.count(gaps.length),
    rate_ratio: slot.x(rateRatio), wallet_share: slot.pct(walletShare), volume_6h_quiet: slot.usd(quietEarlier ? token.metrics.volume.h6 : null),
    wallets_24h: slot.count(token.metrics.wallets.h24),
    buyers: slot.count(token.metrics.buyers24h), sellers: slot.count(token.metrics.sellers24h),
    ...goldenSlots(token.metrics),
    probe_usd: slot.usd(methodology.positionProbeUsd),
    run_snapshots: slot.count(run?.snapshots), run_hours: slot.num(run?.hours),
    // Zombie state: the strongest fired signal. A move: the reason recorded with it. Other states: the rule reason.
    evidence: slot.text(!moved && zombie && hits.length ? lowerFirst(strip(hits[0].evidence)!) : strip(reason ? lowerFirst(reason) : null)),
    first_reason: slot.text(strip(firstSentence(reason))),
    first_clause: slot.text(strip(firstClause(reason))),
    // The move's time without its date when it falls on the snapshot's date, which the snapshot line already prints.
    moved_time: slot.text(moved && meta.asOf && moved.at.slice(0, 10) === meta.asOf.slice(0, 10) ? `${moved.at.slice(11, 16)} UTC` : null),
  };
  const zombieNote = zombie || (!moved && snapshotScore >= methodology.zombieScore) || (atSnapshot && snapshotScore >= methodology.zombieScore)
    ? say('NOTE_ZOMBIE', 'x_post', {}, seed) : null;
  const stamp = say('SNAPSHOT', 'x_post', slots, seed);
  // Liquidity Flow of the main pool at the snapshot shown, docs/METHODOLOGY.md#liquidity-flow. Optional: added when it fits.
  const flow = !past && liquidityFlow && liquidityFlow.level !== 'Unknown' ? liquidityFlow : null;
  const liquidityLine = flow ? say(flow.lp === 'removed' ? 'POST_LIQUIDITY_LP' : 'POST_LIQUIDITY', 'x_post', {
    level: slot.text(flow.level), change: slot.change(flow.change), window: slot.text(flow.hours == null ? null : `${Math.round(flow.hours)}h`),
    before: slot.usd(flow.reserveBefore), after: slot.usd(flow.reserveNow), depth: slot.pct(flow.depth == null ? null : Math.abs(flow.depth)),
  }, seed) : null;
  // Exit lines, longest first. Without holder data the reference position is sized instead of printing Unknown.
  const holderKnown = exit.level !== 'Unknown';
  const exitLines = (holderKnown
    ? [say('POST_EXIT', 'x_post', slots, seed), say('POST_EXIT_SHORT', 'x_post', slots, seed), say('POST_EXIT_SHORT', 'x_post', { ...slots, reserve_usd: null }, seed)]
    : [say('POST_EXIT_PROBE', 'x_post', slots, seed), say('POST_EXIT_PROBE', 'x_post', { ...slots, reserve_usd: null }, seed)])
    .filter((line): line is string => !!line);
  const exitMeter = holderKnown
    ? { title: 'Exit Capacity · holder estimate', meter: { value: exit.shareOfReserve, text: exit.headline, zones: exitZones() } }
    : probe.share != null
      ? { title: `Exit Capacity · ${format(methodology.positionProbeUsd, 'usd')} reference`, meter: { value: probe.share, text: say('READ_TAG_PROBE', 'read_tag', { probe_usd: slots.probe_usd, level: slots.probe_level }, seed) ?? '', zones: exitZones() } }
      : null;

  if (moved) {
    // The headline names the move and the rule's main clause; the full recorded reason is the first column below it.
    const headline = say('CARD_HEAD_MOVE', 'card_dek', { ...slots, reason: slots.first_clause }, seed) ?? '';
    const dek = after ? say('CARD_DEK_LATER', 'card_dek', slots, seed) : durability?.text[0] ?? null;
    // A move recorded at the snapshot shown takes its time from the snapshot line, which every post carries.
    const headCode = zombie && atSnapshot ? 'POST_TOKEN_MOVE_ZOMBIE' : 'POST_TOKEN_MOVE';
    const heads = (atSnapshot ? [say(headCode, 'x_post', { ...slots, moved_at: null }, seed)]
      : [say(headCode, 'x_post', slots, seed), say('POST_TOKEN_MOVE_TIME', 'x_post', slots, seed)]).filter((line): line is string => !!line);
    const later = after ? say('POST_LATER', 'x_post', slots, seed) : null;
    const outcomeCode = run ? { held: 'POST_RUN_HELD', reverted: 'POST_RUN_REVERTED', onward: 'POST_RUN_ONWARD', pending: 'POST_RUN_PENDING' }[run.move!.check] : null;
    const outcomes = outcomeCode ? [say(outcomeCode, 'x_post', slots, seed), outcomeCode === 'POST_RUN_HELD' ? say('POST_RUN_HELD_SHORT', 'x_post', slots, seed) : null]
      .filter((line): line is string => !!line) : [];
    const whyLines = [
      say('POST_RULE', 'x_post', slots, seed), say('POST_RULE', 'x_post', { ...slots, evidence: slots.first_reason }, seed),
      say('POST_RULE_SHORT', 'x_post', slots, seed), say('POST_RULE_SHORT', 'x_post', { ...slots, evidence: slots.first_reason }, seed),
      say('POST_RULE_SHORT', 'x_post', { ...slots, evidence: slots.first_clause }, seed),
    ].filter((line, index, all): line is string => !!line && all.indexOf(line) === index);
    const market = !past && questions?.lead ? questions : null;
    const marketLine = market ? say('POST_MARKET', 'x_post', { finding: slot.text(strip(market.lead!.text)) }, seed) : null;
    // The longest head, why and outcome lines that fit together, in that order of preference: the reason is kept whole longest.
    const combos = whyLines.flatMap((why) => heads.flatMap((head) => (outcomes.length ? outcomes : [null]).map((outcome) => ({ head, why, outcome }))));
    const pick = combos.find(({ head, why, outcome }) => fitsPost([head, later, why, outcome, zombieNote, stamp])) ?? combos.at(-1)
      ?? { head: heads.at(-1) ?? null, why: null, outcome: outcomes.at(-1) ?? null };
    const { head, why, outcome } = pick;
    const required = (line: string | null) => [head, later, line, outcome, zombieNote, stamp];
    // The move, why and how it did are the post; the market line comes next, then the position against the reserve.
    const post = fitPost([
      { text: head, required: true },
      { text: later, required: true },
      { text: why, required: true },
      { text: outcome, required: true },
      { text: marketLine, required: false },
      { text: exitLines.find((line) => fitsPost([...required(why), marketLine, line]) || fitsPost([...required(why), line])) ?? null, required: false },
      { text: liquidityLine, required: false },
      { text: zombieNote, required: true },
      { text: stamp, required: true },
    ]);
    const changes = (moved.changes ?? []).filter((pair) => pair.before !== pair.after);
    const columns: Column[] = [{ title: 'Why the rule fired', lines: [moved.reason] }];
    if (market) columns.push({ title: 'What changed in the market', lines: [
      market.lead!.text,
      ...market.rows.filter((row) => row.kind === 'finding' && row.key !== market.lead!.key && row.key !== 'next').map((row) => ({ text: row.answer, kind: 'caveat' as const })),
    ] });
    if (changes.length) columns.push({ title: 'Recorded at the move', pairs: changes });
    if (columns.length < 3 && exitMeter) columns.push(exitMeter);
    const exitShown = columns.includes(exitMeter!) || post.some((line) => /Exit /.test(line));
    return {
      headline, dek, state: shownState, post,
      card: {
        label: 'Token Autopsy', hook: 'MOVE', portraits: [{ ...token, state: shownState }], asOf: meta.asOf, moveAt: moved.at, grade, subject: { title: `$${ticker}`, sub: mint },
        state: { from: moved.from, to: shownState }, headline, dek, columns: columns.slice(0, 3),
        notices: [zombie ? say('NOTE_ZOMBIE', 'notice', {}, seed) : null, exitShown ? say('NOTE_EXIT', 'notice', {}, seed) : null, say('NOTE_MARKS', 'notice', {}, seed)],
      } satisfies CardModel,
    };
  }

  // No move in focus: the state, its grade or its signals.
  const headline = say(golden ? 'CARD_HEAD_GOLDEN' : grade ? 'CARD_HEAD_WATCH_GRADE' : zombie ? 'CARD_HEAD_ZOMBIE' : 'CARD_HEAD_STATE', 'card_dek', slots, seed) ?? '';
  const postSlots = grade ? { ...slots, ticker: slot.ticker(Array.from(ticker).slice(0, 10).join('')) } : slots;
  const head = say(grade ? 'POST_TOKEN_WATCH_GRADE' : zombie ? 'POST_TOKEN_ZOMBIE' : 'POST_TOKEN_STATE', 'x_post', postSlots, seed);
  const dek = durability?.text[0] ?? null;
  const why = say(golden ? 'POST_GOLDEN_CHECKS' : grade === 'Clean' ? 'POST_CLEAN_CHECKS'
    : grade === 'Revival' ? 'POST_REVIVAL_CHECKS' : 'POST_WHY', 'x_post', slots, seed);
  const gradeExit = grade && holderKnown ? [say('POST_WATCH_HOLDER', 'x_post', slots, seed), say('POST_WATCH_HOLDER_SHORT', 'x_post', slots, seed)] : [];
  const stateExit = [...exitLines.slice(0, 1), ...gradeExit, ...exitLines.slice(1)].filter((line): line is string => !!line);
  const shortWhy = golden ? say('POST_GOLDEN_CHECKS', 'x_post', { ...slots, setup_at: null }, seed)
    : grade === 'Revival' ? say('POST_REVIVAL_CHECKS', 'x_post', { ...slots, wallet_share: null }, seed)
      : grade === 'Clean' ? say('POST_WATCH_GAPS_SHORT', 'x_post', slots, seed) : null;
  const buyerGap = grade === 'Clean' && gaps.length === 1 && gaps[0].key === 'flow'
    ? say('POST_CLEAN_FLOW_GAP', 'x_post', slots, seed) : null;
  const options = [buyerGap, why, shortWhy].filter((line): line is string => !!line);
  if (!options.length) options.push('');
  const compact = options.flatMap((reasonLine) => stateExit.map((line) => ({ reasonLine, line })))
    .find(({ reasonLine, line }) => fitsPost([head, zombie ? null : reasonLine, line, zombieNote, stamp]));
  const post = fitPost([
    { text: head, required: true },
    { text: compact?.reasonLine ?? shortWhy ?? why, required: !zombie },
    { text: compact?.line ?? stateExit.at(-1), required: true },
    { text: liquidityLine, required: false },
    { text: zombieNote, required: true },
    { text: stamp, required: true },
  ]);
  const whyLines = zombie && hits.length ? hits.slice(0, 3).map((hit) => hit.evidence) : [reason].filter((line): line is string => !!line);
  const columns: Column[] = [
    grade && watch ? { title: golden ? 'Why Golden' : 'Golden checks', checks: watch.checks, grade }
      : { title: zombie ? 'Why: Zombie signals that fired' : 'Why this state', lines: whyLines },
    ...(exitMeter ? [exitMeter] : []),
  ];
  return {
    headline, dek, state: shownState, post,
    card: {
      label: 'Token Autopsy', hook: 'TOKEN', portraits: [token], asOf: meta.asOf, grade, subject: { title: `$${ticker}`, sub: mint },
      state: { from: null, to: shownState }, headline, dek, columns,
      notices: [zombieNote ? say('NOTE_ZOMBIE', 'notice', {}, seed) : null, exitMeter ? say('NOTE_EXIT', 'notice', {}, seed) : null, say('NOTE_MARKS', 'notice', {}, seed)],
    } satisfies CardModel,
  };
}

const topicTicker = (symbol: string, fallback: string) => Array.from(symbol.trim() || fallback).slice(0, 16).join('').toUpperCase();
const colorFlow = (change: number) => change > 0 ? stateHue.Alive : change < 0 ? stateHue.Zombie : ink.muted;
const windowTime = (at: string) => at.slice(0, 16).replace('T', ' ');
const groups: Record<WhoGroup, { label: string; phrase: string; color: string }> = {
  entry: { label: 'Large entries held', phrase: 'large-entry wallets that held', color: stateHue.Golden },
  buyOnly: { label: 'Bought only', phrase: 'buy-only wallets', color: stateHue.Alive },
  twoWay: { label: 'Bought and sold', phrase: 'wallets that bought and sold', color: '#b99bff' },
  sellOnly: { label: 'Sold only', phrase: 'sell-only wallets', color: stateHue.Zombie },
};

function topicPost(asOf: string, headline: string, dek: string | null = null, seed = asOf) {
  return fitPost([
    { text: headline, required: true },
    { text: dek, required: false },
    { text: say('SNAPSHOT', 'x_post', { as_of: slot.time(asOf) }, seed), required: true },
  ]);
}

/** Topic cards read the same evidence as the block that opens them. Null means the evidence is unavailable. */
export function tokenTopicModel(view: Autopsy, topic: TokenShareTopic): (Omit<RenderedCard, 'png'> & { card: CardModel }) | null {
  const { token, meta, who, liquidityFlow: flow, story, answer, outcome, depth, golden, category } = view;
  if (!meta.asOf || meta.snapshotId == null) return null;
  const asOf = meta.asOf;
  const seed = `${token.mint}|${asOf}|${topic}`;
  const label = tokenShareTopics[topic].title;
  const ticker = topicTicker(token.symbol, token.mint.slice(0, 6));
  const postLine = (code: string, slots: Slots) => say(code, 'x_post', { ticker: slot.ticker(ticker), state: slot.text(token.state), ...slots }, seed) ?? '';
  const notice = (code: string, slots: Slots = {}) => say(code, 'notice', slots, seed);
  const base = { label, asOf, hook: tokenHooks[topic], portraits: [token], subject: { title: `$${ticker}` }, state: { to: token.state } };
  let headline: string;
  let dek: string | null = null;
  let postDetail: string | null = null;
  let cardHeadline: string | null = null;
  let columns: Column[];
  let notices: (string | null)[] = [];
  switch (topic) {
    case 'move-metrics': {
      const move = view.pin?.move;
      if (!move) return null;
      const pairs = (move.changes ?? []).filter((pair) => pair.before !== pair.after).slice(0, 3);
      headline = postLine('SHARE_FEED_MOVE', { from_state: slot.text(move.from), to_state: slot.text(move.to), moved_at: slot.time(move.at) });
      const rule = postLine('POST_WHY', { evidence: slot.text(strip(firstClause(move.reason))) });
      const stamp = say('SNAPSHOT', 'x_post', { as_of: slot.time(asOf) }, seed);
      const caveat = move.to === 'Zombie' ? say('NOTE_ZOMBIE', 'x_post', {}, seed) : null;
      const post = fitPost([
        { text: headline, required: true },
        { text: rule, required: false },
        ...pairs.map((pair) => ({ text: postLine('SHARE_FEED_PAIR', { metric: slot.text(pair.label), before: slot.text(pair.before), after: slot.text(pair.after) }), required: false })),
        { text: caveat, required: true }, { text: stamp, required: true },
      ]);
      const next = view.questions?.rows.find((row) => row.key === 'next');
      columns = [{ title: 'Rule recorded at the move', lines: [move.reason, ...(next ? [next.answer] : [])] }];
      if (pairs.length) columns.unshift({ title: 'Previous reading to the move', pairs });
      return { headline, dek: move.reason, state: move.to, post, card: {
        ...base, label: 'Lifecycle Feed', moveAt: move.at, state: { from: move.from, to: move.to }, headline, columns,
        notices: [move.to === 'Zombie' ? notice('NOTE_ZOMBIE') : null],
      } satisfies CardModel };
    }
    case 'move-trading': {
      const move = view.pin?.move;
      if (!move) return null;
      const { sample } = view.structure;
      const before = sample.windows.find((window) => window.label === 'Before move');
      const after = sample.windows.find((window) => window.label === 'After move');
      if (!sample.comparable || !before || !after || before.top5Share == null || after.top5Share == null) {
        const card = tokenTopicModel(view, 'wallets');
        if (card) return { ...card, card: { ...card.card, hook: 'MOVE_TRADING', label: 'Lifecycle Feed · Wallet sample' } };
        const metrics = view.structure.rows.filter((row) => row.before != null && row.at != null && ['turnover', 'perWallet', 'buyers'].includes(row.key));
        if (!metrics.length) return null;
        headline = postLine('SHARE_FEED_MOVE', { from_state: slot.text(move.from), to_state: slot.text(move.to), moved_at: slot.time(move.at) });
        dek = postLine('SHARE_FEED_TRADE_COVERAGE', {});
        const value = metrics[0];
        const detail = postLine('SHARE_FEED_PAIR', { metric: slot.text(value.label), before: slot.text(value.before), after: slot.text(value.at) });
        const post = fitPost([
          { text: headline, required: true }, { text: detail, required: false }, { text: dek, required: true },
          { text: say('SNAPSHOT', 'x_post', { as_of: slot.time(asOf) }, seed), required: true },
        ]);
        return { headline, dek, state: move.to, post, card: {
          ...base, label: 'Lifecycle Feed', state: { from: move.from, to: move.to }, headline, dek,
          columns: [{ title: 'Pool trading measures · before to at the move', pairs: metrics.map((row) => ({ label: row.label, before: row.before!, after: row.at! })) }], notices: [],
        } satisfies CardModel };
      }
      headline = postLine('SHARE_FEED_WALLET_SHIFT', { before: slot.pct(before.top5Share), after: slot.pct(after.top5Share) });
      dek = postLine('SHARE_FEED_TRADE_SHIFT', { before_trades: slot.count(before.trades), after_trades: slot.count(after.trades),
        before_volume: slot.usd(before.volumeUsd), after_volume: slot.usd(after.volumeUsd) });
      const busiest = '#b99bff', rest = ink.line;
      const windowLabel = (window: typeof before) => `${window.label} · ${windowTime(window.from)} to ${windowTime(window.to)} UTC`;
      columns = [{
        title: 'Who made the observed volume',
        tracks: [before, after].map((window) => ({ label: window.label,
          detail: `${format(window.top5Share, 'pct')} · ${window.wallets.toLocaleString('en-US')} wallets`,
          segments: [{ count: window.top5Share!, color: busiest }, { count: 1 - window.top5Share!, color: rest }],
        })),
        legend: [{ label: 'Five busiest wallets', color: busiest }, { label: 'Other wallets', color: ink.soft }],
      }, { title: 'Before to after · observed trades', pairs: [
        { label: 'Trades', before: before.trades.toLocaleString('en-US'), after: after.trades.toLocaleString('en-US') },
        { label: 'Volume', before: format(before.volumeUsd, 'usd'), after: format(after.volumeUsd, 'usd') },
        ...(before.twoSidedShare != null && after.twoSidedShare != null ? [{
          label: 'Volume from wallets that bought and sold', before: format(before.twoSidedShare, 'pct'), after: format(after.twoSidedShare, 'pct'),
        }] : []),
      ] }];
      notices = [windowLabel(before), windowLabel(after)];
      return { headline, dek, state: move.to, post: topicPost(asOf, headline, dek, seed), card: {
        ...base, label: 'Lifecycle Feed', state: { from: move.from, to: move.to }, headline, dek, columns, notices,
      } satisfies CardModel };
    }
    case 'category': {
      const points = category.points.filter((point) => point.reserveUsd > 0);
      const self = points.find((point) => point.self);
      if (category.rank == null || points.length < 2 || !self) return null;
      const title = category.key === 'launchpad' && category.name !== 'Direct DEX'
        ? `tokens launched on ${category.name}` : `${category.name} tokens`;
      headline = postLine('SHARE_CATEGORY_RANK', { rank: slot.text(`#${category.rank}`), n: slot.count(category.n),
        category: slot.text(title), reserve: slot.usd(self.reserveUsd) });
      const turnover = (point: typeof self) => point.volumeUsd / point.reserveUsd;
      dek = postLine('SHARE_CATEGORY_TURNOVER', { volume: slot.usd(self.volumeUsd), turnover: slot.x(turnover(self)) });
      const xs = points.map((point) => Math.log10(point.reserveUsd));
      const ys = points.map((point) => Math.log10(Math.max(0.001, turnover(point))));
      const [x0, x1] = peerSpan(xs, 0.15);
      const [y0, y1] = peerSpan(ys, 0.2);
      const position = (value: number, lo: number, hi: number) => Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
      const multiple = (value: number) => value < 0.01 ? '<0.01×' : `${new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(value)}×`;
      columns = [{
        title: `${points.length} plotted · white ring marks $${ticker}`,
        scale: '24h volume / reserve · log scales',
        range: `${multiple(10 ** y0)} to ${multiple(10 ** y1)}`,
        labels: [10 ** x0 < 0.01 ? '<$0.01' : format(10 ** x0, 'usd'), 'Main pool reserve', format(10 ** x1, 'usd')],
        plot: points.map((point, index) => ({ x: position(xs[index], x0, x1), y: position(ys[index], y0, y1),
          radius: point.self ? 11 : 4, color: stateHue[point.state], focus: point.self })).sort((a, b) => Number(a.focus) - Number(b.focus)),
      }, { title: 'Selected token · snapshot', kpis: [
        { label: 'Main pool reserve', value: format(self.reserveUsd, 'usd') },
        { label: 'Trading volume · 24h', value: format(self.volumeUsd, 'usd') },
        { label: 'Wallets · 24h', value: format(self.wallets, 'count') },
      ] }];
      break;
    }
    case 'snapshot': {
      headline = postLine('POST_TOKEN_STATE', {});
      dek = token.reason;
      const full = postLine('POST_WHY', { evidence: slot.text(strip(dek)) });
      const concise = postLine('POST_WHY', { evidence: slot.text(strip(firstClause(dek))) });
      const caveat = token.state === 'Zombie' ? say('NOTE_ZOMBIE', 'x_post', {}, seed) : null;
      const stamp = say('SNAPSHOT', 'x_post', { as_of: slot.time(asOf) }, seed);
      const reason = fitsPost([headline, full, caveat, stamp]) ? full : concise;
      const post = fitPost([
        { text: headline, required: true }, { text: reason, required: true },
        { text: caveat, required: true }, { text: stamp, required: true },
      ]);
      columns = [{ title: 'Recorded state evidence', lines: [dek] }, {
        title: 'Main pool at this snapshot',
        kpis: [{ label: 'Reserve', value: format(token.metrics.reserveUsd, 'usd') },
          { label: 'Volume · 24h', value: format(token.metrics.volume.h24, 'usd') },
          { label: 'Wallets · 24h', value: format(token.metrics.wallets.h24, 'count') }],
      }];
      return { headline, dek, state: token.state, post, card: { ...base, headline, columns,
        notices: [token.state === 'Zombie' ? notice('NOTE_ZOMBIE') : null] } satisfies CardModel };
    }
    case 'wallets': {
      if (!who.window || !who.points.length || who.window.volumeUsd <= 0) return null;
      const { from, to, trades, wallets } = who.window;
      const ranked = [...who.groups].sort((a, b) => b.share - a.share);
      const lead = ranked[0];
      const reserve = who.reserveUsd && who.reserveUsd > 0 ? who.reserveUsd : null;
      const points = who.points.map((point) => ({ ...point, volume: point.boughtUsd + point.soldUsd }))
        .filter((point) => point.volume > 0);
      if (!lead || !points.length) return null;
      const high = Math.max(...points.map((point) => point.volume));
      const low = Math.min(...points.map((point) => point.volume));
      const scale = (value: number) => reserve ? format(value / reserve, 'pct') : format(value, 'usd');
      headline = postLine('SHARE_WALLETS', { share: slot.pct(lead.share), group: slot.text(groups[lead.key].phrase), trades: slot.count(trades) });
      columns = [{
        title: `Wallet map · ${points.length} busiest wallets`,
        scale: reserve ? 'Volume / reserve · log scale' : 'USD volume · log scale',
        range: `${scale(low)} to ${scale(high)}`,
        plot: points.map((point) => ({
          x: (walletMapSide((point.boughtUsd - point.soldUsd) / point.volume, point.wallet) + 1.1) / 2.2,
          y: high === low ? 0.5 : Math.log(point.volume / low) / Math.log(high / low),
          radius: 3 + 8 * Math.sqrt(point.volume / high), color: groups[point.group].color,
        })),
      }, {
        title: 'Share of observed volume',
        stack: who.groups.map(({ key, share }) => ({ ...groups[key], value: share })),
      }];
      notices = [notice('SHARE_WINDOW', { from: slot.time(from), to: slot.time(to), wallets: slot.count(wallets), trades: slot.count(trades) })];
      postDetail = postLine('SHARE_TRADES_THROUGH', { to: slot.time(to) });
      break;
    }
    case 'liquidity': {
      if (flow.level === 'Unknown' || flow.reserveBefore == null || flow.reserveNow == null || flow.change == null || flow.hours == null) return null;
      headline = postLine('SHARE_RESERVE', {
        hours: slot.num(flow.hours), before: slot.usd(flow.reserveBefore), after: slot.usd(flow.reserveNow), change: slot.change(flow.change),
      });
      cardHeadline = say('SHARE_RESERVE_CARD', 'card_dek', { change: slot.change(flow.change), hours: slot.num(flow.hours) }, seed);
      columns = [{
        title: `Main pool · ${flow.level}`,
        barHeight: 18,
        bars: [
          { label: 'Earlier reading', value: flow.reserveBefore, text: format(flow.reserveBefore, 'usd'), color: ink.muted },
          { label: 'This snapshot', value: flow.reserveNow, text: format(flow.reserveNow, 'usd'), color: colorFlow(flow.change) },
        ],
      }];
      if (flow.text[1]) columns.push({ title: 'Reserve evidence', lines: flow.text.slice(1, 2) });
      notices = [notice('SHARE_RESERVE_NOTE')];
      break;
    }
    case 'outcome': {
      if (!outcome.n) return null;
      headline = postLine('SHARE_OUTCOME', { kept: slot.count(outcome.to[token.state]), n: slot.count(outcome.n), hours: slot.count(outcome.hours) });
      const observed = states.filter((state) => outcome.to[state]).sort((a, b) => outcome.to[b] - outcome.to[a]);
      columns = [{
        title: `State ${outcome.hours}h later · ${outcome.n} tokens read again`,
        stack: observed.map((state) => ({ label: `${state} · ${outcome.to[state]}`, value: outcome.to[state] / outcome.n, color: stateHue[state] })),
      }];
      if (outcome.depth || outcome.self) columns.push({ title: 'Comparable depth and this token', lines: outcome.text.slice(1) });
      notices = [notice('SHARE_COHORT_HISTORY')];
      break;
    }
    case 'durability': {
      const points = story.points.slice(-methodology.strip.snapshots);
      if (points.length < 2) return null;
      headline = postLine('SHARE_HOLD', { same: slot.count(points.filter((point) => point.state === token.state).length), n: slot.count(points.length) });
      const { hold } = answer;
      columns = [{ title: 'Recorded states · one block per snapshot', sequence: points.map((point) => point.state),
        from: windowTime(new Date(points[0].t).toISOString()), to: `${windowTime(new Date(points.at(-1)!.t).toISOString())} UTC` }];
      const lines = [hold.text, hold.change].filter((line): line is string => !!line);
      if (lines.length) columns.push({ title: 'State Durability', lines });
      break;
    }
    case 'depth': {
      const probe = probeExit(depth.mainReserve);
      if (!depth.mainReserve || probe.share == null) return null;
      const supplemental = view.poolActivity.pools.some((pool) => pool.main && (pool.reserveUsd ?? 0) > 0);
      const basis = supplemental ? (view.sources.kept ? 'kept pool read' : 'pool read') : 'snapshot';
      headline = postLine('SHARE_DEPTH', { reserve: slot.usd(depth.mainReserve), probe_usd: slot.usd(probe.usd),
        share: slot.pct(probe.share), level: slot.text(probe.level), basis: slot.text(basis) });
      columns = [{
        title: 'Observed pools · USD reserve',
        bars: [...depth.pools].sort((a, b) => Number(b.main) - Number(a.main) || b.reserveUsd - a.reserveUsd).slice(0, 3)
          .map((pool) => ({ label: pool.main ? `${pool.dex} · Main` : pool.dex, value: pool.reserveUsd, text: format(pool.reserveUsd, 'usd'), color: pool.main ? stateHue.Alive : '#b99bff' })),
      }, { title: 'Reference position', meter: { value: probe.share, text: depth.text[1] ?? null, zones: exitZones() } }];
      notices = [notice('NOTE_EXIT'), supplemental ? notice('SHARE_POOL_READ', { at: slot.time(view.sources.readAt) }) : null];
      break;
    }
    case 'golden': {
      if (!golden?.entries?.of) return null;
      headline = postLine('SHARE_GOLDEN', { held: slot.count(golden.entries.held), entries: slot.count(golden.entries.of) });
      dek = firstSentence(golden.text);
      columns = [{
        title: `Golden stage · ${golden.stage}`, checks: golden.checks, grade: 'Golden',
      }];
      break;
    }
  }
  return { headline, dek, state: token.state, post: topicPost(asOf, headline, postDetail ?? dek, seed),
    card: { ...base, headline: cardHeadline ?? headline, dek, columns, notices } satisfies CardModel };
}

export function tokenShare(view: Autopsy): Promise<RenderedCard>;
export function tokenShare(view: Autopsy, topic: TokenShareTopic): Promise<RenderedCard | null>;
export async function tokenShare(view: Autopsy, topic?: TokenShareTopic): Promise<RenderedCard | null> {
  const model = topic ? tokenTopicModel(view, topic) : tokenShareModel(view);
  if (!model) return null;
  const { card, ...result } = model;
  const symbol = card.subject?.title;
  const mintLabel = `Mint ${view.token.mint.slice(0, 6)}…${view.token.mint.slice(-4)}`;
  const pngCard = symbol && /[^\x20-\x7e]/.test(symbol)
    ? {
      ...card,
      subject: { ...card.subject, title: mintLabel },
      headline: card.headline.replaceAll(symbol.toUpperCase(), mintLabel).replaceAll(symbol, mintLabel),
    }
    : card;
  return { ...result, dek: result.dek ?? null, png: (await renderModel(pngCard)).toString('base64') };
}

const reserveDelta = ({ flow }: FlowRow) => (flow.reserveNow ?? 0) - (flow.reserveBefore ?? 0);
const signedUsd = (value: number) => `${value < 0 ? '−' : value > 0 ? '+' : ''}${format(Math.abs(value), 'usd')}`;
const heatLabels: Record<HeatKey, string> = { price: 'Price', pace: 'Trading pace', buyers: 'Buyers vs. sellers', wallets: 'Wallet breadth', inflow: 'Inflow or LP added' };

export function marketTopicModel(data: LiquidityMap, topic: Exclude<MarketShareTopic, 'confirm'>) {
  const { hot, leaders, track, read, hours, counts, meta } = data;
  if (!meta.asOf || data.snapshotId == null) return null;
  const asOf = meta.asOf;
  const seed = `${asOf}|${topic}`;
  const postLine = (code: string, slots: Slots) => say(code, 'x_post', slots, seed) ?? '';
  const ticker = (row: FlowRow) => topicTicker(row.symbol, row.mint.slice(0, 6));
  const base = { label: 'Market Pulse', asOf, hook: marketHooks[topic], subject: { title: marketShareTopics[topic].title } };
  let headline: string;
  let dek: string | null = null;
  let columns: Column[];
  let notices: (string | null)[] = [];
  let portraits: Portrait[] = [];
  switch (topic) {
    case 'hot': {
      const lead = hot.rows[0];
      if (!lead) return null;
      portraits = [lead];
      headline = postLine('SHARE_HOT', { ticker: slot.ticker(ticker(lead)), fired: slot.count(lead.fired), signals: slot.count(lead.signals.length),
        state: slot.text(lead.state), hot: slot.count(hot.count), read: slot.count(hot.read) });
      dek = postLine('SHARE_HOT_RESERVE', { reserve: slot.usd(lead.reserveUsd), change: slot.change(lead.flow.change), volume: slot.usd(lead.volume24h) });
      columns = [{
        title: `$${ticker(lead)} · Backed pool`,
        kpis: [{ label: 'Main pool reserve', value: format(lead.reserveUsd, 'usd') },
          { label: 'Trading volume · 24h', value: format(lead.volume24h, 'usd') },
          { label: 'Wallets · 24h', value: format(lead.wallets24h, 'count') }],
      }, { title: 'Heat checks on the lead pool', heat: lead.signals.map(({ key, hit, value }) => ({ label: heatLabels[key], fired: hit || value != null ? hit : null })) },
      { title: 'Hot by liquidity ranking', tokens: hot.rows.slice(0, 3).map((row) => ({ symbol: `$${ticker(row)} · ${row.fired}/${row.signals.length}`, state: row.state })) }];
      notices = [say('SHARE_HEURISTIC_NOTE', 'notice', {}, seed)];
      break;
    }
    case 'leaders': {
      const { added, lost } = leaders;
      if (!added && !lost) return null;
      portraits = [added, lost].filter((row): row is FlowRow => !!row);
      const window = added?.flow.hours ?? lost?.flow.hours ?? hours;
      headline = postLine(added && lost ? 'SHARE_LEADERS' : added ? 'SHARE_GAIN' : 'SHARE_LOSS', {
        hours: slot.num(window), gain: added ? slot.ticker(ticker(added)) : null, gain_usd: added ? slot.usd(reserveDelta(added)) : null,
        loss: lost ? slot.ticker(ticker(lost)) : null, loss_usd: lost ? slot.usd(reserveDelta(lost)) : null,
      });
      columns = [{ title: `Flow · ${read} classified tokens read twice`,
        stack: (['Inflow', 'Steady', 'Outflow'] as const).map((level) => ({
          label: `${level} · ${counts[level]}`, value: counts[level] / read,
          color: level === 'Inflow' ? stateHue.Alive : level === 'Outflow' ? stateHue.Zombie : ink.muted,
        })),
      }];
      for (const row of [added, lost]) {
        if (!row) continue;
        const change = reserveDelta(row);
        columns.push({ title: `${change > 0 ? 'Largest gain' : 'Largest loss'} · $${ticker(row)} · ${row.flow.level}`,
          bars: [{ label: 'Earlier reserve', value: row.flow.reserveBefore!, text: format(row.flow.reserveBefore, 'usd'), color: ink.muted },
            { label: 'This snapshot', value: row.flow.reserveNow!, text: format(row.flow.reserveNow, 'usd'), color: colorFlow(change) }],
        });
      }
      notices = [say('SHARE_RESERVE_NOTE', 'notice', {}, seed)];
      break;
    }
    case 'venues': {
      const { extremes, shown } = venueReserveMoves(data.byDex);
      if (!shown.length) return null;
      headline = postLine('SHARE_VENUE_FLOW', { hours: slot.count(hours), n: slot.count(read) });
      dek = extremes.map((row) => postLine('SHARE_VENUE_SWING', {
        venue: slot.text(row.dex), net: slot.text(signedUsd(row.delta)), n: slot.count(row.tokens),
      })).join(' ') || null;
      columns = [{ title: 'USD reserve change · loss left, gain right · paired pools',
        divergence: shown.map((row) => ({ label: row.dex, detail: `${row.tokens} pools · ${format(row.before, 'usd')} to ${format(row.now, 'usd')}`,
          value: row.delta, text: signedUsd(row.delta) })),
      }];
      notices = [say('SHARE_RESERVE_NOTE', 'notice', {}, seed)];
      break;
    }
    case 'track': {
      const rows = track?.rows.filter((row) => row.active + row.faded > 0);
      if (!track || !rows?.length) return null;
      const lead = rows.find((row) => row.level === 'Outflow') ?? rows[0];
      headline = postLine('SHARE_FLOW_TRACK', { faded: slot.count(lead.faded), n: slot.count(lead.active + lead.faded), hours: slot.num(track.hours), level: slot.text(lead.level) });
      const inflow = rows.find((row) => row.level === 'Inflow');
      if (inflow && inflow !== lead) dek = postLine('SHARE_TRACK_COMPARE', { faded: slot.count(inflow.faded), n: slot.count(inflow.active + inflow.faded) });
      const faded = stateHue.Zombie, active = stateHue.Alive;
      columns = [{ title: 'Outcomes by earlier flow · bars count tokens read again',
        tracks: rows.map((row) => ({
          label: row.level, detail: `${row.faded} of ${row.active + row.faded} faded · ${row.unread} unread`,
          segments: [{ count: row.faded, color: faded }, { count: row.active, color: active }],
        })),
        legend: [{ label: 'Faded · Declining, Zombie or Dormant', color: faded }, { label: 'Active', color: active }],
      }];
      break;
    }
  }
  return { headline, dek, state: '', post: topicPost(asOf, headline, dek, seed), card: { ...base, portraits, headline, dek, columns, notices } satisfies CardModel };
}

export async function marketShare(data: LiquidityMap, topic: Exclude<MarketShareTopic, 'confirm'>) {
  const model = marketTopicModel(data, topic);
  if (!model) return null;
  const { card, ...result } = model;
  return { ...result, png: (await renderModel(card)).toString('base64') };
}

export async function moveConfirmationShare(data: Pulse) {
  const { confirm, meta } = data;
  if (!confirm || !meta.asOf) return null;
  const read = confirm.held + confirm.reverted + confirm.onward;
  if (!read) return null;
  const asOf = meta.asOf;
  const scope = { all: 'All observed', trending: 'CoinGecko trending', watch: 'Snapshot Watchlist' }[data.scope];
  const headline = say('SHARE_MOVE_CONFIRM', 'x_post', { held: slot.count(confirm.held), read: slot.count(read), scope: slot.text(scope) }, asOf)!;
  const dek = say('SHARE_MOVE_WINDOW', 'x_post', { since: slot.time(confirm.since), pending: slot.count(confirm.pending) }, asOf);
  const legend = [{ label: 'Held', color: stateHue.Alive }, { label: 'Moved on', color: ink.muted }, { label: 'Went back', color: stateHue.Zombie }];
  const rows = confirm.byMove.filter((row) => row.held + row.reverted + row.onward > 0).slice(0, 4);
  const card: CardModel = { label: 'Market Pulse', hook: 'CONFIRM', asOf, focus: { value: `${confirm.held} of ${read}`, label: 'moves held' }, subject: { title: 'Move Confirmation' }, headline, dek, notices: [],
    columns: [{ title: 'Recorded transitions · next snapshot', tracks: rows.map((row) => ({
      label: `${row.from} to ${row.to}`, detail: `${row.held} of ${row.held + row.reverted + row.onward} held`,
      segments: [row.held, row.onward, row.reverted].map((count, index) => ({ count, color: legend[index].color })),
    })), legend }],
  };
  return { headline, dek, state: '', post: topicPost(asOf, headline, dek), png: (await renderModel(card)).toString('base64') };
}

export async function dexMapShare(rows: DexMapRow[], meta: Meta) {
  const dex = dexMapReading(rows);
  if (!meta.asOf || !dex) return null;
  const asOf = meta.asOf;
  const seed = `${asOf}|dex-map`;
  const headline = say('SHARE_DEX_MAP', 'x_post', {
    reserve: slot.usd(dex.total), n: slot.count(dex.pooled.length), venues: slot.count(dex.ranked.length),
  }, seed)!;
  const lead = dex.lanes.filter((lane) => lane.name !== 'Other' && lane.flow.read > 0)
    .sort((a, b) => Math.abs(b.flow.net) - Math.abs(a.flow.net))[0];
  const dek = lead && lead.flow.net !== 0 ? say('SHARE_DEX_NET', 'x_post', {
    venue: slot.text(lead.name), hours: slot.count(methodology.liquidityFlow.hours),
    net: slot.text(`${lead.flow.net > 0 ? '+' : '−'}${format(Math.abs(lead.flow.net), 'usd')}`), read: slot.count(lead.flow.read),
  }, seed) : null;
  const card: CardModel = { label: 'Token Screener', hook: 'DEX_MAP', asOf, focus: { value: format(dex.total, 'usd'), label: 'main-pool reserve' }, subject: { title: 'Liquidity by DEX' },
    headline, dek, columns: [{ title: 'Filtered view · one dot per token', dex }],
    notices: [say('SHARE_RESERVE_NOTE', 'notice', {}, seed)] };
  return { post: topicPost(asOf, headline, dek, seed), png: (await renderModel(card)).toString('base64') };
}

export async function survivalShare({ insight, meta, takeaways, launchpads }: SurvivalStudy, scope: string[]) {
  const { aliveShare, zombieShare, dormantShare, launches, days } = insight;
  const cohort = scope.length ? `Filtered Solana cohort (${days}d)` : `Solana launch cohort (${days}d)`;
  const seed = `${meta.asOf}|${scope.join(',')}|card`;
  const finding = takeaways.find((line) => line.kind === 'finding')?.text ?? null;
  const slots: Slots = {
    cohort: slot.text(cohort), launches: slot.count(launches), alive_share: slot.pct(aliveShare), zombie_share: slot.pct(zombieShare),
    dormant_share: slot.pct(dormantShare), filters: slot.text(scope.join(', ')), as_of: slot.time(meta.asOf),
    takeaway: slot.text(finding ? `${strip(finding)}.` : null), days: slot.count(days),
  };
  const filters = say('CARD_FILTERS', 'card_dek', slots, seed);
  const post = fitPost([
    { text: say('POST_COHORT', 'x_post', slots, seed), required: true },
    { text: say('POST_TAKEAWAY', 'x_post', slots, seed), required: false },
    { text: say('NOTE_COHORT', 'x_post', {}, seed), required: true },
    { text: filters, required: false },
    { text: say('SNAPSHOT', 'x_post', slots, seed), required: true },
  ]);
  const pads = launchpads.filter((pad) => pad.aliveRate != null).slice(0, 3);
  const png = await renderModel({
    label: 'Survival Study', hook: 'COHORT', asOf: meta.asOf,
    subject: { title: cohort, sub: filters ? plain(filters) : null },
    headline: say('CARD_HEAD_COHORT', 'card_dek', slots, seed) ?? '',
    columns: [
      { title: 'Lifecycle of the cohort', stack: [
        { label: 'Still trading', value: aliveShare, color: stateHue.Alive },
        { label: 'Zombie signals', value: zombieShare, color: stateHue.Zombie },
        { label: 'Went quiet', value: dormantShare, color: stateHue.Dormant },
      ] },
      { title: 'What it means', lines: [...takeaways].sort((a, b) => Number(a.kind === 'caveat') - Number(b.kind === 'caveat')) },
      ...(pads.length ? [{ title: 'Still trading by launchpad', kpis: pads.map((pad) => ({ label: `${pad.name} · n=${pad.classified}`, value: format(pad.aliveRate, 'pct') })) }] : []),
    ],
    notices: [say('NOTE_COHORT', 'notice', {}, seed), say('NOTE_MARKS', 'notice', {}, seed)],
  });
  return { post, png: png.toString('base64') };
}

/** The selected age is the same minimum-age cell shown in the study, with one scale for every row. */
export async function survivalAgeShare({ ages, insight, launchpadAges, meta }: SurvivalStudy, age: number, scope: string[]) {
  const cell = ages.find((row) => row.days === age && row.enough);
  if (!meta.asOf || !cell) return null;
  const pads = launchpadAges.flatMap((pad) => pad.ages.filter((row) => row.days === age)
    .map((row) => ({ ...row, name: pad.name })));
  const ranked = pads.filter((row) => row.enough).sort((a, b) => b.active / b.n - a.active / a.n);
  const first = ranked[0], last = ranked.at(-1);
  const headline = say('SHARE_STUDY_AGE', 'x_post', {
    age: slot.count(age), active: slot.count(cell.active), n: slot.count(cell.n),
  }, meta.asOf)!;
  const comparison = first && last && first !== last ? say('SHARE_STUDY_AGE_COMPARE', 'x_post', {
    first: slot.text(first.name), first_active: slot.count(first.active), first_n: slot.count(first.n),
    last: slot.text(last.name), last_active: slot.count(last.active), last_n: slot.count(last.n),
  }, meta.asOf) : null;
  const dek = [`${insight.days}d launch window`, ...scope].join(' · ');
  const post = fitPost([
    { text: headline, required: true },
    { text: dek + '.', required: true },
    { text: comparison, required: false },
    { text: say('SNAPSHOT', 'x_post', { as_of: slot.time(meta.asOf) }, meta.asOf), required: true },
  ]);
  const png = await renderModel({ label: 'Survival Study', hook: 'AGE', asOf: meta.asOf, focus: { value: `${age}d+`, label: 'minimum launch age' },
    subject: { title: 'Launchpad Comparison' }, headline, dek,
    columns: [{ title: `Latest Active share · ${age}+ days · 0–100%`, barHeight: 12, bars: pads.map((row) => ({
      label: row.name, value: row.enough ? row.active / row.n : 0,
      text: row.enough ? `${row.active} of ${row.n} · ${(row.active / row.n * 100).toFixed(1)}%` : `n=${row.n} · too few`,
      color: stateHue.Alive,
    })) }],
    notices: [say('SHARE_STUDY_AGE_SCOPE', 'notice', {}, meta.asOf)],
  });
  return { headline, dek, state: '', post, png: png.toString('base64') };
}

const kpiFormat = (kpi: ResearchReport['kpis'][number]) => format(kpi.value, kpi.format);
const kpiChange = (kpi: ResearchReport['kpis'][number]) => (kpi.change == null ? null
  : kpi.changeFormat === 'pp' ? `${kpi.change >= 0 ? '+' : '−'}${Math.abs(kpi.change).toFixed(1)} pp` : `${kpi.change >= 0 ? '+' : '−'}${Math.abs(kpi.change * 100).toFixed(0)}%`);

/** X draft for a Daily Research edition, from its stored text: the finding, one evidence line and the tokens to watch. */
export function researchPost(report: ResearchReport): string[] {
  const seed = `${report.id}|post`;
  const watch = [...report.watch.filter((token) => token.lens?.grade === 'Golden'), ...report.watch.filter((token) => token.lens?.grade !== 'Golden')];
  const tokens = watch.slice(0, 2).map((token) => `$${token.symbol} (${token.lens?.grade === 'Golden' ? 'Golden, ' : ''}${token.state})`).join(', ');
  return fitPost([
    { text: say('POST_RESEARCH', 'x_post', { finding: slot.text(report.title.replace(/\.?$/, '.')) }, seed), required: true },
    { text: tokens ? say('POST_WATCH', 'x_post', { tokens: slot.text(tokens) }, seed) : null, required: false },
    { text: report.evidence[1] ? say('POST_TAKEAWAY', 'x_post', { takeaway: slot.text(`${report.evidence[1].label} ${lowerFirst(report.evidence[1].text)}`) }, seed) : null, required: false },
    { text: say('NOTE_ZOMBIE', 'x_post', {}, seed), required: true },
    { text: say('SNAPSHOT', 'x_post', { as_of: slot.time(report.asOf) }, seed), required: true },
  ]);
}

/**
 * X thread for a Daily Research edition: the edition post first (the share dialog adds the CoinGecko footer and link),
 * then what happened, the evidence, the Golden count of the watchlist and the bottom line with attribution and the
 * snapshot time. Every line is text already generated for the edition; a post keeps whole sentences within one X post.
 */
export function researchThread(report: ResearchReport): string[][] {
  const seed = `${report.id}|thread`;
  const fit = (texts: (string | null | undefined)[]) => {
    const kept: string[] = [];
    for (const sentence of texts.filter(Boolean).map((text) => plain(text!)).flatMap((text) => text.split(/(?<=[.!?])\s+/))) {
      const next = [...kept, sentence.trim()].join(' ');
      if (xLength(next) <= xLimit) kept.push(sentence.trim()); else break;
    }
    return kept.length ? [kept.join(' ')] : null;
  };
  const posts = [
    researchPost(report),
    fit([report.whatHappened]),
    fit(report.evidence.slice(0, 3).map((item) => `${item.label} ${lowerFirst(item.text)}`)),
    report.watchCoverage?.text ? fit([report.watchCoverage.text]) : null,
    [...(fit([report.bottomLine]) ?? []), say('NOTE_ZOMBIE', 'x_post', {}, seed), say('ATTRIBUTION', 'x_post', { as_of: slot.time(report.asOf) }, seed)]
      .filter((line): line is string => !!line).map(plain),
  ];
  return posts.filter((post): post is string[] => !!post && post.length > 0);
}

/** PNG for a Daily Research edition. */
export async function researchCard(report: ResearchReport): Promise<Buffer> {
  const seed = `${report.id}|card`;
  const points = report.series.filter((point) => point.t <= Date.parse(report.asOf));
  const evidence = report.evidence.filter((item) => item.label === 'Zombie share:' || item.label === 'Turnover:');
  return renderModel({
    label: 'Daily Research', hook: 'EDITION', asOf: report.asOf,
    headline: report.title,
    columns: [
      { title: 'Trending · change vs prior day', kpis: report.kpis.slice(0, 2).map((kpi) => ({
        label: kpi.label.replace(/^Trending /, ''), value: kpiFormat(kpi), change: kpiChange(kpi), up: kpi.change == null ? null : kpi.change >= 0,
      })) },
      ...(points.length > 1 ? [{ title: 'Trending pool reserve · USD', timeline: points.map(({ t, reserve }) => ({ t, value: reserve })), tone: stateHue.Alive }] : []),
      ...(evidence.length ? [{ title: 'Trading evidence', lines: evidence.map((item) => `${item.label} ${item.text}`) }] : []),
    ],
    notices: [say('NOTE_ZOMBIE', 'notice', {}, seed),
      points.length > 1 ? say('SHARE_EDITION_TREND_SCOPE', 'notice', {}, seed) : null],
  });
}

export async function editionFindingShare(report: ResearchReport, topic: ResearchShareTopic, trending: TokenRow[] = []) {
  const { asOf, series, launchpadAges } = report;
  const seed = `${report.id}|${topic}`;
  const sayPost = (code: string, slots: Slots) => say(code, 'x_post', slots, seed);
  let headline: string | null;
  let dek: string | null = null;
  let columns: Column[];
  let notice: string | null;
  let focus: CardModel['focus'];
  if (topic === 'zombie') {
    if (!trending.length) return null;
    const zombies = trending.filter((row) => row.state === 'Zombie').length;
    headline = sayPost('SHARE_EDITION_ZOMBIE', { zombies: slot.count(zombies), n: slot.count(trending.length),
      share: slot.pct(zombies / trending.length) });
    focus = { value: `${zombies} of ${trending.length}`, label: 'read Zombie' };
    const unknown = trending.filter((row) => row.state === 'Unknown').length;
    columns = [{ title: 'CoinGecko trending at publication', stack: [
      { label: 'Zombie', value: zombies / trending.length, color: stateHue.Zombie, detail: String(zombies) },
      { label: 'Other classified states', value: (trending.length - zombies - unknown) / trending.length, color: '#7098ce', detail: String(trending.length - zombies - unknown) },
      { label: 'Unknown', value: unknown / trending.length, color: stateHue.Unknown, detail: String(unknown) },
    ] }];
    const evidence = report.evidence.find((item) => item.label === 'Zombie share:');
    if (evidence) columns.push({ title: 'Edition evidence', lines: [evidence.text] });
    notice = say('NOTE_ZOMBIE', 'notice', {}, seed);
  } else if (topic === 'trend') {
    const points = series.filter((point) => point.t <= Date.parse(asOf));
    const first = points[0], last = points.at(-1);
    if (!first || !last || last.t <= first.t || first.reserve <= 0 || first.volume <= 0) return null;
    headline = sayPost('SHARE_EDITION_TREND', {
      days: slot.num((last.t - first.t) / 86400000), reserve_change: slot.change(last.reserve / first.reserve - 1),
      volume_change: slot.change(last.volume / first.volume - 1),
    });
    dek = sayPost('SHARE_EDITION_TREND_VALUES', { reserve_before: slot.usd(first.reserve), reserve_now: slot.usd(last.reserve),
      volume_before: slot.usd(first.volume), volume_now: slot.usd(last.volume) });
    columns = [
      { title: 'Trending pool reserve · USD', timeline: points.map(({ t, reserve }) => ({ t, value: reserve })), tone: stateHue.Alive },
      { title: 'Trending 24h volume · USD', timeline: points.map(({ t, volume }) => ({ t, value: volume })), tone: '#b99bff' },
    ];
    notice = say('SHARE_EDITION_TREND_SCOPE', 'notice', {}, seed);
  } else {
    if (!launchpadAges?.length) return null;
    const ages = launchpadAges[0].ages.map((age) => age.days).reverse();
    const ranked = ages.map((days) => launchpadAges.flatMap((row) => row.ages.filter((age) => age.days === days && age.enough)
      .map((age) => ({ ...age, name: row.name }))).sort((a, b) => b.active / b.n - a.active / a.n));
    const comparison = ranked.find((group) => group.length >= 2) ?? ranked.find((group) => group.length);
    if (!comparison) return null;
    const first = comparison[0], last = comparison.at(-1)!;
    headline = sayPost(comparison.length > 1 ? 'SHARE_EDITION_COHORT' : 'SHARE_EDITION_COHORT_ONE', {
      age: slot.count(first.days), first: slot.text(first.name), first_active: slot.count(first.active), first_n: slot.count(first.n),
      last: slot.text(last.name), last_active: slot.count(last.active), last_n: slot.count(last.n),
    });
    columns = [{ title: 'Active at publication · count and share by minimum age', ageTable: launchpadAges }];
    notice = say('SHARE_EDITION_COHORT_SCOPE', 'notice', {}, seed);
  }
  if (!headline) return null;
  const png = await renderModel({ label: 'Daily Research', hook: researchHooks[topic], asOf, focus, subject: { title: researchShareTopics[topic].title },
    headline, dek, columns, notices: [notice] });
  const post = topic === 'zombie' ? fitPost([
    { text: headline, required: true },
    { text: say('NOTE_ZOMBIE', 'x_post', {}, seed), required: true },
    { text: say('SNAPSHOT', 'x_post', { as_of: slot.time(asOf) }, seed), required: true },
  ]) : topicPost(asOf, headline, dek, seed);
  return { headline, dek, state: '', post, png: png.toString('base64') };
}
