import type { ResearchReport } from '../shared/types.ts';
import { Hono } from 'hono';
import { z } from 'zod';
import { CoinGeckoError } from './coingecko.ts';
import { researchCard, researchPost, survivalShare, tokenShare } from './media/card.ts';
import { createReport, listReports, readReport, reportUpdate, withRead } from './media/daily.ts';
import { takeSnapshot } from './snapshot.ts';
import { autopsy, NotFound, tokenChart } from './views/autopsy.ts';
import { pulse } from './views/pulse.ts';
import { screener, rowRead } from './views/screener.ts';
import { survival } from './views/survival.ts';
import { walletAddress, walletCheck, WalletUnavailable } from './wallet.ts';
import { iconFor, monogram, storedSymbol } from './icons.ts';
import { clientKey, limiters, limits, sameOrigin, securityHeaders } from './security.ts';

const mint = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
const uuid = z.string().uuid();
const snapshotId = z.coerce.number().int().positive().max(2147483647).optional();

export const app = new Hono();

app.use('/api/*', securityHeaders);
app.use('/api/*', async (c, next) => {
  await next();
  if (!c.res.headers.has('cache-control')) c.header('cache-control', 'no-store');
});

app.get('/api/pulse', async (c) => {
  const compareDays = Math.min(90, Math.max(1, Number(c.req.query('compare') ?? 7) || 7));
  const selected = snapshotId.safeParse(c.req.query('snapshot'));
  if (!selected.success) return c.json({ error: 'Invalid snapshot ID.' }, 400);
  // The previous visit arrives as an ISO time from the reader's browser; anything else is ignored.
  const since = new Date(c.req.query('since') ?? '');
  const scope = c.req.query('scope');
  return c.json(await pulse(compareDays, scope === 'all' || scope === 'watch' ? scope : 'trending', selected.data,
    Number.isNaN(since.getTime()) ? undefined : since));
});
app.get('/api/tokens', async (c) => {
  try {
    const selected = snapshotId.safeParse(c.req.query('snapshot'));
    if (!selected.success) return c.json({ error: 'Invalid snapshot ID.' }, 400);
    const since = c.req.query('movedSince');
    const movedSince = since === undefined ? undefined : new Date(since);
    if (movedSince && Number.isNaN(movedSince.getTime())) return c.json({ error: 'Invalid lifecycle window.' }, 400);
    const data = await screener(selected.data, movedSince);
    if (selected.data !== undefined && !data.meta.asOf) return c.json({ error: 'That snapshot is no longer available.' }, 404);
    return c.json(data);
  } catch (error) {
    console.error('Token snapshot read failed:', error);
    return c.json({ error: 'The server could not read the saved token snapshot.' }, 503);
  }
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
  if (icon && 'redirect' in icon) return c.redirect(icon.redirect, 302);
  if (icon) return c.body(new Uint8Array(icon.body), 200, { 'content-type': icon.type, 'cache-control': 'public, max-age=86400' });
  return c.body(monogram(id, await storedSymbol(id).catch(() => '')), 200, {
    'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
  });
});
app.get('/api/tokens/:mint/share', async (c) => {
  const selected = snapshotId.safeParse(c.req.query('snapshot'));
  if (!selected.success) return c.json({ error: 'Invalid snapshot ID.' }, 400);
  return c.json(await tokenShare(await autopsy(mint.parse(c.req.param('mint')), selected.data)));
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
  return c.json(await autopsy(mint.parse(c.req.param('mint')), selected.data));
});
const survivalFilters = (q: Record<string, string | undefined>) => ({
  launchpad: q.launchpad || undefined, dex: q.dex || undefined, sector: q.sector || undefined,
  days: q.days ? Number(q.days) : undefined, age: q.age || undefined,
});
app.get('/api/survival', async (c) => c.json(await survival(survivalFilters(c.req.query()))));
app.get('/api/survival/share', async (c) => {
  const filters = survivalFilters(c.req.query());
  const scope = [filters.launchpad, filters.dex, filters.sector, filters.age]
    .filter((value): value is string => !!value).map((value) => value.slice(0, 32));
  return c.json(await survivalShare(await survival(filters), scope));
});
/** A report as published plus what changed since, read from the newer snapshots. */
const withUpdate = async (stored: ResearchReport | null) => {
  if (!stored) return null;
  const report = await withRead(stored);
  return { ...report, share: researchPost(report), update: await reportUpdate(report) ?? undefined };
};
app.get('/api/research', async (c) => c.json({ report: await withUpdate(await readReport()), library: await listReports() }));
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
  const report = await createReport();
  return report ? c.json(report, 201) : c.json({ error: 'No snapshot yet.' }, 409);
});
app.post('/api/snapshots/refresh', async (c) => {
  if (!sameOrigin(c.req.header('origin'), c.req.url)) return c.json({ error: 'Open Token Pulse on its own origin.' }, 403);
  // A hosted deployment collects on its cron only, so a visitor cannot spend the API key on collection.
  if (process.env.VERCEL) return c.json({ error: 'Snapshots run on the hourly schedule.' }, 403);
  if (!limiters.refresh.take('refresh')) return c.json({ error: 'A snapshot ran recently. Try again later.' }, 429);
  return c.json(await takeSnapshot());
});
app.get('/api/cron/snapshot', async (c) => {
  const secret = process.env.CRON_SECRET;
  if (!secret && process.env.VERCEL) return c.json({ error: 'Set CRON_SECRET to enable the hosted schedule.' }, 503);
  if (secret && c.req.header('authorization') !== `Bearer ${secret}`) return c.json({ error: 'Unauthorized.' }, 401);
  return c.json(await takeSnapshot());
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
  const status = error instanceof CoinGeckoError ? error.status : (error as { status?: number }).status;
  console.error(error);
  if (status === 429) return c.json({ error: 'CoinGecko rate limit reached. Try again in a minute.' }, 429);
  return c.json({ error: 'Unable to retrieve CoinGecko data. Try again shortly.' }, 502);
});
