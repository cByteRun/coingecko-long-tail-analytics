import type { CompactTokenIndex, Metrics, ResearchReport, ScreenerPage, ScreenerResponse, TokenIndex } from '../shared/types.ts';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { etag } from 'hono/etag';
import { timing } from 'hono/timing';
import { z } from 'zod';
import { pack } from '../shared/pack.ts';
import { brotli } from './brotli.ts';
import { CoinGeckoError, creditsPaused } from './coingecko.ts';
import { StoreUnavailable, storeWritable } from './storage/files.ts';
import { dexMapShare, editionFindingShare, marketShare, moveConfirmationShare, researchCard, researchPost, researchThread, survivalAgeShare, survivalShare, tokenShare } from './media/card.ts';
import { marketShareTopics, researchPng, researchShareTopics, tokenShareTopics, type MarketShareTopic, type ResearchShareTopic, type TokenShareTopic } from '../shared/share.ts';
import { createReport, editionLaunchpads, listReports, readReport, reportUpdate, withRead } from './media/daily.ts';
import { rowsOf } from './store.ts';
import { holdText, quotaHold } from './quota.ts';
import { takeSnapshot } from './snapshot.ts';
import { NotFound, tokenChart } from './views/autopsy.ts';
import { readFileSync } from 'node:fs';
import { forwardArtifact, forwardCsv, forwardOutcomesCsv, forwardSeals } from './forward-artifacts.ts';
import { forwardRead, pulse } from './views/pulse.ts';
import { lifecycleFeed } from './views/feed.ts';
import { screener, rowRead } from './views/screener.ts';
import { survival } from './views/survival.ts';
import { cachedCard, unfurlHtml } from './media/unfurl.ts';
import { cachedDepth, cachedAutopsy, cachedFeed, cachedLiquidity, cachedLiveLiquidity, cachedPoolFlows, cachedPulse, cachedResearchNow, cachedScreener, syncReads, warmReads } from './views/cached.ts';
import { walletAddress, walletCheck, WalletUnavailable } from './wallet.ts';
import { iconFor, monogram, storedSymbol } from './icons.ts';
import { clientKey, limiters, limits, sameOrigin, securityHeaders } from './security.ts';

const mint = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
const uuid = z.string().uuid();
const snapshotId = z.coerce.number().int().positive().max(2147483647).optional();
const tokenTopic = z.custom<TokenShareTopic>((topic) => typeof topic === 'string' && Object.hasOwn(tokenShareTopics, topic)).optional();
const marketTopic = z.custom<MarketShareTopic>((topic) => typeof topic === 'string' && Object.hasOwn(marketShareTopics, topic));
const readAutopsy = cachedAutopsy;
/** A projection of a cached response, kept as long as that response is, so repeated reads cost no mapping. */
function projection<T extends object, P>(project: (data: T) => P) {
  const kept = new WeakMap<T, P>();
  return (data: T): P => {
    if (!kept.has(data)) kept.set(data, project(data));
    return kept.get(data)!;
  };
}
/** The path only draws a sparkline, so six significant digits are enough. Every other number is sent as stored. */
const drawn = (path: Metrics['pricePath']) => path.map((price) => (price == null ? null : Number(price.toPrecision(6))));
/** `/api/tokens` without each row's signal evidence: Token Autopsy sends it, and each row's read says which signals fired. */
const screenerPage = projection((data: ScreenerResponse): ScreenerPage => ({
  ...data, tokens: data.tokens.map(({ signals: _signals, metrics, ...row }) => ({ ...row, metrics: { ...metrics, pricePath: drawn(metrics.pricePath) } })),
}));
/** `/api/tokens?view=lite`: the rows without their texts. */
const tokenIndex = projection((data: ScreenerResponse): TokenIndex => ({
  meta: data.meta, snapshotId: data.snapshotId,
  tokens: data.tokens.map(({ signals: _s, read: _r, why: _w, reason: _e, metrics: { pricePath: _p, ...metrics }, ...row }) => ({ ...row, metrics })),
}));
/** `/api/tokens?view=compact`: what the shell reads. */
const compactTokenIndex = projection((data: ScreenerResponse): CompactTokenIndex => ({
  meta: data.meta,
  snapshotId: data.snapshotId,
  tokens: data.tokens.map(({
    mint, pool, symbol, name, image, launchpad, sector, trendingRank, state, score, held, durability, golden, liquidity,
    metrics: { reserveUsd, volume, wallets },
  }) => ({
    mint, pool, symbol, name, image, launchpad, sector, trendingRank, state, score, held, durability, golden, liquidity,
    metrics: { reserveUsd, volume: { h24: volume.h24 }, wallets: { h24: wallets.h24 } },
  })),
}));
/** `format=packed`: the same response without repeated keys, shared/pack.ts. The app reads its token lists this way. */
const packed = projection((data: object) => pack(data));
/** Snapshot JSON and token evidence have distinct freshness windows. */
const snapshotReadPath = /^\/api\/(pulse|tokens|feed|survival|research|liquidity)(\/|$)/;
const sharedSnapshots = new Set(['/api/pulse', '/api/tokens', '/api/feed', '/api/survival', '/api/research', '/api/liquidity', '/api/liquidity/pools']);
const sharedEvidence = /^\/api\/(tokens\/[^/]+(?:\/(?:chart|depth|read))?|research\/[^/]+)$/;
const personalQuery = ['since', 'mints', 'movedSince', 'read'];

export const app = new Hono();

app.use('/api/*', timing({ total: true, enabled: true, autoEnd: true }));
app.use('/api/*', securityHeaders);
// JSON compresses more than tenfold; images and small bodies pass through unchanged. Gzip serves clients without Brotli.
app.use('/api/*', compress());
app.use('/api/*', brotli);
app.use('/api/*', async (c, next) => {
  await next();
  if (c.res.headers.has('cache-control')) return;
  const query = new URL(c.req.url).searchParams;
  const personal = personalQuery.some((key) => query.has(key)) || c.req.header('authorization') !== undefined;
  const snapshot = sharedSnapshots.has(c.req.path);
  const evidence = sharedEvidence.test(c.req.path);
  const readable = c.req.method === 'GET' && (c.res.status === 200 || c.res.status === 304);
  if (!readable || personal || (!snapshot && !evidence)) {
    c.header('cache-control', 'no-store');
    return;
  }
  c.header('cache-control', snapshot ? 'private, max-age=120' : 'private, no-cache');
  if (c.res.status === 200) {
    // A hosted store changes only with a deployment, which starts with an empty edge cache, so the edge answers in between.
    const [fresh, stale] = snapshot ? (storeWritable() ? [1200, 300] : [604800, 0]) : [600, 600];
    c.header('cdn-cache-control', `public, s-maxage=${fresh}, stale-while-revalidate=${stale}`);
  }
});
// A repeated read of an unchanged snapshot answers 304 without the body. Weak, because the body may be compressed.
app.use('/api/*', etag({ weak: true }));
// Snapshot reads first check the shared data version, so caches of this instance never outlive a write elsewhere.
// Icons are left out: one page asks for dozens, and their image is read from the store by the route itself.
app.use('/api/*', async (c, next) => {
  if (c.req.method === 'GET' && snapshotReadPath.test(c.req.path) && !c.req.path.endsWith('/icon')) await syncReads();
  await next();
});

app.get('/api/proof/forward', (c) => c.json({ forward: forwardRead(), seals: forwardSeals() }));
app.get('/api/proof/forward.csv', (c) => {
  const ledger = forwardCsv();
  if (!ledger) return c.notFound();
  c.header('content-type', 'text/csv; charset=utf-8');
  c.header('content-disposition', 'attachment; filename="forward-ledger.csv"');
  return c.body(ledger);
});
app.get('/api/proof/outcomes.csv', (c) => {
  c.header('content-type', 'text/csv; charset=utf-8');
  c.header('content-disposition', 'attachment; filename="forward-outcomes.csv"');
  return c.body(forwardOutcomesCsv());
});
app.get('/api/proof/forward/:id/:kind', (c) => {
  const { id, kind } = c.req.param();
  const path = forwardArtifact(id, kind);
  if (!path) return c.notFound();
  c.header('content-type', 'application/json');
  c.header('content-disposition', `attachment; filename="${path.split('/').at(-1)}"`);
  return c.body(new Uint8Array(readFileSync(path)));
});

app.get('/api/pulse', async (c) => {
  const compareDays = Math.min(90, Math.max(1, Number(c.req.query('compare') ?? 7) || 7));
  const selected = snapshotId.safeParse(c.req.query('snapshot'));
  if (!selected.success) return c.json({ error: 'Invalid snapshot ID.' }, 400);
  // The previous visit arrives as an ISO time from the reader's browser; anything else is ignored.
  const since = new Date(c.req.query('since') ?? '');
  const scope = c.req.query('scope');
  const view = scope === 'all' || scope === 'watch' ? scope : 'trending';
  const data = Number.isNaN(since.getTime())
    ? await cachedPulse(compareDays, view, selected.data)
    : await pulse(compareDays, view, selected.data, since);
  return c.json(data);
});
app.get('/api/feed', async (c) => {
  const list = c.req.query('mints');
  const mints = list ? new Set(list.split(',').slice(0, 200).map((id) => mint.parse(id))) : undefined;
  const scope = c.req.query('scope') === 'all' ? 'all' : 'trending';
  const readAt = moveParam(c.req.query('read'));
  return c.json(mints || readAt ? await lifecycleFeed(scope, mints, readAt) : await cachedFeed(scope));
});
app.get('/api/tokens', async (c) => {
  try {
    const selected = snapshotId.safeParse(c.req.query('snapshot'));
    if (!selected.success) return c.json({ error: 'Invalid snapshot ID.' }, 400);
    const since = c.req.query('movedSince');
    const movedSince = since === undefined ? undefined : new Date(since);
    if (movedSince && Number.isNaN(movedSince.getTime())) return c.json({ error: 'Invalid lifecycle window.' }, 400);
    const then = snapshotId.safeParse(c.req.query('then'));
    if (!then.success) return c.json({ error: 'Invalid snapshot ID.' }, 400);
    const thenScope = c.req.query('thenScope');
    const comparison: Parameters<typeof screener>[2] = then.data === undefined ? undefined
      : { id: then.data, scope: thenScope === 'all' || thenScope === 'watch' ? thenScope : 'trending' };
    const data = movedSince
      ? await screener(selected.data, movedSince, comparison)
      : await cachedScreener(selected.data, comparison);
    if (selected.data !== undefined && !data.meta.asOf) return c.json({ error: 'That snapshot is no longer available.' }, 404);
    const view = c.req.query('view');
    const body = view === 'compact' ? compactTokenIndex(data) : view === 'lite' ? tokenIndex(data) : screenerPage(data);
    return c.json(c.req.query('format') === 'packed' ? packed(body) : body);
  } catch (error) {
    console.error('Token snapshot read failed:', error);
    return c.json({ error: 'The server could not read the saved token snapshot.' }, 503);
  }
});
app.get('/api/liquidity', async (c) => {
  const selected = snapshotId.safeParse(c.req.query('snapshot'));
  if (!selected.success) return c.json({ error: 'Invalid snapshot ID.' }, 400);
  return c.json(selected.data === undefined && c.req.query('fallback') === '1'
    ? await cachedLiveLiquidity() : await cachedLiquidity(selected.data));
});
app.get('/api/liquidity/pools', async (c) => {
  const selected = snapshotId.safeParse(c.req.query('snapshot'));
  if (!selected.success) return c.json({ error: 'Invalid snapshot ID.' }, 400);
  return c.json(await cachedPoolFlows(selected.data));
});
app.post('/api/tokens/dex-map/share', async (c) => {
  if (!sameOrigin(c.req.header('origin'), c.req.url)) return c.json({ error: 'Open Token Pulse on its own origin.' }, 403);
  const request = z.object({ snapshot: snapshotId.pipe(z.number()), mints: z.array(mint).min(2).max(5000) })
    .safeParse(await c.req.json().catch(() => null));
  if (!request.success) return c.json({ error: 'A snapshot and the filtered tokens are required.' }, 400);
  const { snapshot, mints } = request.data;
  const data = await cachedScreener(snapshot);
  const ids = new Set(mints);
  const rows = data.tokens.filter((row) => ids.has(row.mint));
  if (rows.length !== ids.size) return c.json({ error: 'Some tokens are unavailable in the selected snapshot.' }, 404);
  const card = await dexMapShare(rows, data.meta);
  return card ? c.json(card) : c.json({ error: 'There are too few pooled tokens to share this map.' }, 404);
});
app.get('/api/tokens/:mint/chart', async (c) => {
  const pool = c.req.query('pool');
  return c.json(await tokenChart(mint.parse(c.req.param('mint')), mint.parse(pool)));
});
// Every token gets an icon: a redirect to an allowed image host, or an SVG monogram. See server/icons.ts.
app.get('/api/tokens/:mint/icon', async (c) => {
  const id = mint.parse(c.req.param('mint'));
  if (!limiters.icon.take(clientKey(c))) return c.body(monogram(id, ''), 200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' });
  const icon = await iconFor(id);
  // The edge keeps an icon for a week and a monogram for a day, so a page of icons does not start a function for each.
  c.header('cdn-cache-control', `public, s-maxage=${icon ? 604800 : 86400}`);
  if (icon && 'redirect' in icon) {
    c.header('cache-control', 'public, max-age=86400');
    return c.redirect(icon.redirect, 302);
  }
  if (icon) return c.body(new Uint8Array(icon.body), 200, { 'content-type': icon.type, 'cache-control': 'public, max-age=86400' });
  return c.body(monogram(id, await storedSymbol(id).catch(() => '')), 200, {
    'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
  });
});
app.get('/api/tokens/:mint/share', async (c) => {
  const selected = snapshotId.safeParse(c.req.query('snapshot'));
  if (!selected.success) return c.json({ error: 'Invalid snapshot ID.' }, 400);
  const topic = tokenTopic.safeParse(c.req.query('topic'));
  if (!topic.success) return c.json({ error: 'Unknown share topic.' }, 400);
  const { card } = await shareCard(mint.parse(c.req.param('mint')), selected.data, moveParam(c.req.query('move')), topic.data);
  return c.json(card);
});
app.get('/api/tokens/:mint/depth', async (c) => {
  const selected = snapshotId.safeParse(c.req.query('snapshot'));
  if (!selected.success) return c.json({ error: 'Invalid snapshot ID.' }, 400);
  const result = await cachedDepth(mint.parse(c.req.param('mint')), selected.data);
  return result ? c.json(result) : c.json({ error: 'Token is not in that snapshot.' }, 404);
});
app.get('/api/tokens/:mint/read', async (c) => {
  const selected = snapshotId.safeParse(c.req.query('snapshot'));
  if (!selected.success) return c.json({ error: 'Invalid snapshot ID.' }, 400);
  const result = await rowRead(mint.parse(c.req.param('mint')), selected.data);
  return result ? c.json(result) : c.json({ error: 'Token is not in that snapshot.' }, 404);
});
app.get('/api/tokens/:mint', async (c) => {
  const selected = snapshotId.safeParse(c.req.query('snapshot'));
  if (!selected.success) return c.json({ error: 'Invalid snapshot ID.' }, 400);
  return c.json(await readAutopsy(mint.parse(c.req.param('mint')), selected.data, moveParam(c.req.query('move'))));
});
/** The move a finding names: an ISO time, ignored when it does not parse. */
const moveParam = (value: string | undefined) => (value && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : undefined);
const survivalFilters = (q: Record<string, string | undefined>) => ({
  launchpad: q.launchpad || undefined, dex: q.dex || undefined, sector: q.sector || undefined,
  days: q.days ? Number(q.days) : undefined, age: q.age || undefined,
});
const studyRead = async (query: Record<string, string | undefined>) => {
  const selected = snapshotId.parse(query.snapshot);
  const filters = survivalFilters(query);
  const data = await survival(filters, selected);
  if (selected != null && !data.meta.asOf) throw new NotFound('Study snapshot not found.');
  return { filters, data };
};
app.get('/api/survival', async (c) => c.json((await studyRead(c.req.query())).data));
const studyShare = async (query: Record<string, string | undefined>) => {
  const { data, filters } = await studyRead(query);
  const scope = Object.entries({ 'Launch source': filters.launchpad, DEX: filters.dex, Sector: filters.sector, 'Age bucket': filters.age })
    .flatMap(([label, value]) => value ? [`${label}: ${value.slice(0, 32)}`] : []);
  if (query.minAge === undefined) return survivalShare(data, scope);
  const card = await survivalAgeShare(data, Number(query.minAge), scope);
  if (!card) throw new NotFound('This age has insufficient evidence for the comparison.');
  return card;
};
app.get('/api/survival/share', async (c) => c.json(await studyShare(c.req.query())));
// Share links that unfurl on X and in chat apps: Open Graph page and the same PNG card as the share dialog.
const shareCard = async (id: string, snapshot: number | undefined, move: string | undefined, topic?: TokenShareTopic) => {
  const view = await readAutopsy(id, snapshot, move);
  // The pinned move is part of the key: two findings on one token at one snapshot are two cards.
  const card = await cachedCard(`${id}|${view.meta.snapshotId ?? view.meta.asOf}|${view.pin?.move?.at ?? ''}|${topic ?? ''}`, async () => {
    const category = topic === 'category' ? await cachedDepth(id, view.meta.snapshotId) : null;
    const result = topic ? await tokenShare(category ? { ...view, category: category.category } : view, topic) : await tokenShare(view);
    if (!result) throw new NotFound('This finding has no shareable evidence in the selected snapshot.');
    return result;
  });
  return { view, card };
};
/** Public origin for absolute share URLs: PUBLIC_ORIGIN when set, else the forwarded or requested host. */
const publicOrigin = (c: { req: { url: string; header: (name: string) => string | undefined } }) => {
  if (process.env.PUBLIC_ORIGIN) return process.env.PUBLIC_ORIGIN;
  const url = new URL(c.req.url);
  const host = c.req.header('x-forwarded-host') ?? c.req.header('host') ?? url.host;
  const proto = c.req.header('x-forwarded-proto') ?? url.protocol.replace(':', '');
  return /^[\w.-]+(:\d+)?$/.test(host) && /^https?$/.test(proto) ? `${proto}://${host}` : url.origin;
};
const unfurlCsp = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'";
const marketExport = z.object({ snapshot: snapshotId.pipe(z.number()), topic: marketTopic,
  scope: z.enum(['all', 'trending', 'watch']).default('trending'), since: z.iso.datetime().optional() });
const marketCard = ({ snapshot, topic, scope, since }: z.infer<typeof marketExport>) => cachedCard(`market|${snapshot}|${topic}|${scope}|${since ?? ''}`, async () => {
  const card = topic === 'confirm'
    ? await moveConfirmationShare(since ? await pulse(7, scope, snapshot, new Date(since)) : await cachedPulse(7, scope, snapshot))
    : await marketShare(await cachedLiquidity(snapshot), topic);
  if (!card) throw new NotFound('This finding has no shareable evidence in the selected snapshot.');
  return card;
});
app.get('/api/pulse/share/:topic', async (c) => {
  const selected = marketExport.safeParse({ ...c.req.query(), topic: c.req.param('topic') });
  if (!selected.success) return c.json({ error: 'A valid snapshot and share topic are required.' }, 400);
  return c.json(await marketCard(selected.data));
});
app.get('/api/share/market/:topic', async (c) => {
  const selected = marketExport.safeParse({ ...c.req.query(), topic: c.req.param('topic') });
  if (!selected.success) return c.json({ error: 'A valid snapshot and share topic are required.' }, 400);
  const { snapshot, topic, scope, since } = selected.data;
  const card = await marketCard(selected.data);
  const query = new URLSearchParams({ snapshot: String(snapshot) });
  if (topic === 'confirm') {
    if (scope !== 'trending') query.set('scope', scope);
    if (since) query.set('since', since);
  }
  const { title, anchor } = marketShareTopics[topic];
  c.header('content-security-policy', unfurlCsp);
  c.header('cache-control', 'public, max-age=600');
  return c.html(unfurlHtml({ title: `${title} · Token Pulse`, description: card.headline,
    image: `/api/share/market/${topic}/card.png?${query}`, target: `/pulse?${query}#${anchor}`, origin: publicOrigin(c) }));
});
app.get('/api/share/market/:topic/card.png', async (c) => {
  const selected = marketExport.safeParse({ ...c.req.query(), topic: c.req.param('topic') });
  if (!selected.success) return c.json({ error: 'A valid snapshot and share topic are required.' }, 400);
  const { png } = await marketCard(selected.data);
  return c.body(new Uint8Array(Buffer.from(png, 'base64')), 200, {
    'content-type': 'image/png', 'cache-control': 'public, max-age=86400', 'cross-origin-resource-policy': 'cross-origin',
  });
});
app.get('/api/share/token/:mint', async (c) => {
  const id = mint.parse(c.req.param('mint'));
  const selected = snapshotId.safeParse(c.req.query('snapshot'));
  if (!selected.success) return c.json({ error: 'Invalid snapshot ID.' }, 400);
  const topic = tokenTopic.safeParse(c.req.query('topic'));
  if (!topic.success) return c.json({ error: 'Unknown share topic.' }, 400);
  const pinned = moveParam(c.req.query('move'));
  const { view, card } = await shareCard(id, selected.data, pinned, topic.data);
  const params = new URLSearchParams();
  if (view.meta.snapshotId != null) params.set('snapshot', String(view.meta.snapshotId));
  if (params.size && pinned) params.set('move', pinned);
  const target = `/autopsy/${id}${params.size ? `?${params}` : ''}${topic.data ? `#${tokenShareTopics[topic.data].anchor}` : pinned ? '#state-hold' : ''}`;
  if (topic.data) params.set('topic', topic.data);
  c.header('content-security-policy', unfurlCsp);
  c.header('cache-control', 'public, max-age=600');
  return c.html(unfurlHtml({
    title: `$${(view.token.symbol || id.slice(0, 6)).toUpperCase()} · ${topic.data ? tokenShareTopics[topic.data].title : view.pin?.move ? `${view.pin.move.from} → ${view.pin.move.to}` : card.state} · Token Pulse`,
    description: [card.headline, card.dek].filter(Boolean).join(' '), image: `/api/share/token/${id}/card.png${params.size ? `?${params}` : ''}`, target, origin: publicOrigin(c),
  }));
});
app.get('/api/share/token/:mint/card.png', async (c) => {
  const id = mint.parse(c.req.param('mint'));
  const selected = snapshotId.safeParse(c.req.query('snapshot'));
  if (!selected.success) return c.json({ error: 'Invalid snapshot ID.' }, 400);
  const topic = tokenTopic.safeParse(c.req.query('topic'));
  if (!topic.success) return c.json({ error: 'Unknown share topic.' }, 400);
  const { card } = await shareCard(id, selected.data, moveParam(c.req.query('move')), topic.data);
  return c.body(new Uint8Array(Buffer.from(card.png, 'base64')), 200, {
    'content-type': 'image/png', 'cache-control': selected.data ? 'public, max-age=86400' : 'public, max-age=600', 'cross-origin-resource-policy': 'cross-origin',
  });
});
app.get('/api/share/survival', async (c) => {
  const query = c.req.query();
  const card = await studyShare(query);
  const params = new URL(c.req.url).search;
  c.header('content-security-policy', unfurlCsp);
  c.header('cache-control', 'public, max-age=600');
  return c.html(unfurlHtml({
    title: 'Survival Study · Token Pulse',
    description: card.post[0] ?? '',
    image: `/api/share/survival/card.png${params}`,
    target: `/survival${params}${query.minAge == null ? '#study-insight' : '#launchpads'}`,
    origin: publicOrigin(c),
  }));
});
app.get('/api/share/survival/card.png', async (c) => {
  const { png } = await studyShare(c.req.query());
  return c.body(new Uint8Array(Buffer.from(png, 'base64')), 200, {
    'content-type': 'image/png', 'cache-control': 'public, max-age=600', 'cross-origin-resource-policy': 'cross-origin',
  });
});

app.get('/api/share/research/:id', async (c) => {
  const report = await readReport(uuid.parse(c.req.param('id')));
  if (!report) return c.json({ error: 'Report not found.' }, 404);
  c.header('content-security-policy', unfurlCsp);
  c.header('cache-control', 'public, max-age=3600');
  return c.html(unfurlHtml({
    title: `${report.title} · Token Pulse`, description: report.dek || report.highlight || '',
    image: researchPng(report.id), target: `/research/${report.id}`, origin: publicOrigin(c),
  }));
});

const editionTopic = z.custom<ResearchShareTopic>((value) => typeof value === 'string' && Object.hasOwn(researchShareTopics, value));
const editionParams = z.object({ id: uuid, topic: editionTopic });
const editionCard = (id: string, topic: ResearchShareTopic) => cachedCard(`edition|${id}|${topic}`, async () => {
  const report = await readReport(id);
  if (!report) throw new NotFound('Report not found.');
  const launchpadAges = topic === 'cohorts' ? await editionLaunchpads(report) : undefined;
  const rows = topic === 'zombie' && report.snapshotId != null ? await rowsOf(report.snapshotId) : [];
  const card = await editionFindingShare({ ...report, launchpadAges }, topic, rows.filter((row) => row.trendingRank != null));
  if (!card) throw new NotFound('This edition has insufficient evidence for this share.');
  return card;
});
app.get('/api/research/:id/share/:topic', async (c) => {
  const { id, topic } = editionParams.parse(c.req.param());
  return c.json(await editionCard(id, topic));
});
app.get('/api/share/research/:id/:topic', async (c) => {
  const { id, topic } = editionParams.parse(c.req.param());
  const { title, anchor } = researchShareTopics[topic];
  const card = await editionCard(id, topic);
  c.header('content-security-policy', unfurlCsp);
  c.header('cache-control', 'public, max-age=600');
  return c.html(unfurlHtml({ title: `${title} · Token Pulse`, description: card.headline,
    image: `/api/share/research/${id}/${topic}/card.png`, target: `/research/${id}#${anchor}`, origin: publicOrigin(c) }));
});
app.get('/api/share/research/:id/:topic/card.png', async (c) => {
  const { id, topic } = editionParams.parse(c.req.param());
  const { png } = await editionCard(id, topic);
  return c.body(new Uint8Array(Buffer.from(png, 'base64')), 200, {
    'content-type': 'image/png', 'cache-control': 'public, max-age=86400', 'cross-origin-resource-policy': 'cross-origin',
  });
});

/** A report as published plus what changed since, read from the newer snapshots. */
const withUpdate = async (stored: ResearchReport | null) => {
  if (!stored) return null;
  const report = await withRead(stored);
  const [update, launchpadAges] = await Promise.all([reportUpdate(report), editionLaunchpads(report)]);
  return { ...report, launchpadAges, share: researchPost(report), thread: researchThread(report), update: update ?? undefined };
};
// The published edition stays as published; `now` is the read of the newest snapshot, rendered on request.
app.get('/api/research', async (c) => {
  const [report, library, now] = await Promise.all([readReport().then(withUpdate), listReports(), cachedResearchNow()]);
  return c.json({ report, library, now });
});
app.get('/api/research/:id', async (c) => {
  const report = await withUpdate(await readReport(uuid.parse(c.req.param('id'))));
  return report ? c.json(report) : c.json({ error: 'Report not found.' }, 404);
});
app.get('/api/research/:id/card.png', async (c) => {
  const report = await readReport(uuid.parse(c.req.param('id')));
  if (!report) return c.json({ error: 'Report not found.' }, 404);
  try {
    const png = await researchCard(report);
    return c.body(new Uint8Array(png), 200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=31536000, immutable' });
  } catch (error) {
    console.error('Research PNG rendering failed:', report.id, error);
    return c.json({ error: 'The server could not render the research card.' }, 500);
  }
});

/** Writes are allowed from the app's own origin only. */
app.post('/api/research', async (c) => {
  if (!sameOrigin(c.req.header('origin'), c.req.url)) return c.json({ error: 'Open Token Pulse on its own origin.' }, 403);
  // A hosted deployment serves the editions it was shipped with; collection writes new ones.
  if (!storeWritable()) return c.json({ error: 'Editions are written with a scheduled snapshot.' }, 403);
  const report = await createReport();
  return report ? c.json(report, 201) : c.json({ error: 'No snapshot yet.' }, 409);
});
app.post('/api/snapshots/refresh', async (c) => {
  if (!sameOrigin(c.req.header('origin'), c.req.url)) return c.json({ error: 'Open Token Pulse on its own origin.' }, 403);
  // A hosted deployment does not collect, so a visitor cannot spend the API key on collection.
  if (!storeWritable()) return c.json({ error: 'Snapshots run on a schedule.' }, 403);
  if (!limiters.refresh.take('refresh')) return c.json({ error: 'A snapshot ran recently. Try again later.' }, 429);
  const hold = await quotaHold();
  if (hold) return c.json({ error: holdText(hold) }, 429);
  const result = await takeSnapshot();
  void warmReads();
  return c.json(result);
});

// Wallet Check: the address travels in the body, so it stays out of URLs, logs and browser history. Nothing is stored.
app.post('/api/wallet', async (c) => {
  // JSON only: a cross-site form or text/plain request cannot reach the route without a CORS preflight, which fails.
  if (!c.req.header('content-type')?.toLowerCase().startsWith('application/json')) return c.json({ error: 'Send {"address": "…"} as JSON.' }, 415);
  if (!sameOrigin(c.req.header('origin'), c.req.url)) return c.json({ error: 'Open Token Pulse on its own origin.' }, 403);
  const client = clientKey(c);
  if (!limiters.walletMinute.take(client) || !limiters.walletDay.take(client)) return c.json({ error: 'Too many wallet checks from this connection. Try again later.' }, 429);
  if (!limiters.walletGlobal.take('all')) return c.json({ error: 'Wallet Check reached its daily limit. Try again tomorrow.' }, 429);
  const text = await c.req.text();
  if (text.length > limits.body) return c.json({ error: 'Send {"address": "…"} as JSON.' }, 413);
  let input: unknown;
  try { input = (JSON.parse(text) as { address?: unknown } | null)?.address; } catch { input = null; }
  const address = typeof input === 'string' ? walletAddress(input) : null;
  if (!address) return c.json({ error: 'That is not a Solana wallet address or a link that contains one.' }, 400);
  return c.json(await walletCheck(address));
});

app.notFound((c) => c.json({ error: 'Route not found.' }, 404));
app.onError((error, c) => {
  if (error instanceof z.ZodError) return c.json({ error: 'Invalid Solana address or id.' }, 400);
  if (error instanceof NotFound) return c.json({ error: error.message }, 404);
  if (error instanceof WalletUnavailable) return c.json({ error: error.message }, error.status as 429 | 502 | 503);
  console.error(error);
  if (error instanceof StoreUnavailable) {
    return c.json({ error: 'Stored snapshots are temporarily unavailable. Try again shortly.' }, 503);
  }
  if (error instanceof CoinGeckoError) {
    if (error.message === creditsPaused) return c.json({ error: creditsPaused }, 503);
    if (error.status === 429) return c.json({ error: 'CoinGecko rate limit reached. Try again in a minute.' }, 429);
    return c.json({ error: 'Unable to retrieve CoinGecko data. Try again shortly.' }, 502);
  }
  return c.json({ error: 'Unable to complete this request. Try again shortly.' }, 500);
});
