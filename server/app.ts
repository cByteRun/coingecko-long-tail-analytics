import { Hono } from 'hono';
import { z } from 'zod';
import { CoinGeckoError } from './coingecko.ts';
import { renderCard, survivalShare, tokenShare } from './media/card.ts';
import { createReport, listReports, readReport } from './media/daily.ts';
import { takeSnapshot } from './snapshot.ts';
import { autopsy, NotFound, tokenChart } from './views/autopsy.ts';
import { pulse } from './views/pulse.ts';
import { screener } from './views/screener.ts';
import { survival } from './views/survival.ts';

const mint = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
const uuid = z.string().uuid();

export const app = new Hono();

app.use('/api/*', async (c, next) => {
  await next();
  if (!c.res.headers.has('cache-control')) c.header('cache-control', 'no-store');
});

app.get('/api/pulse', async (c) => c.json(await pulse(Math.min(90, Math.max(1, Number(c.req.query('compare') ?? 7) || 7)))));
app.get('/api/tokens', async (c) => {
  try {
    return c.json(await screener());
  } catch (error) {
    console.error('Token snapshot read failed:', error);
    return c.json({ error: 'The server could not read the saved token snapshot.' }, 503);
  }
});
app.get('/api/tokens/:mint/chart', async (c) => {
  const pool = c.req.query('pool');
  return c.json(await tokenChart(mint.parse(c.req.param('mint')), mint.parse(pool)));
});
app.get('/api/tokens/:mint/share', async (c) => c.json(await tokenShare(await autopsy(mint.parse(c.req.param('mint'))))));
app.get('/api/tokens/:mint', async (c) => c.json(await autopsy(mint.parse(c.req.param('mint')))));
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
app.get('/api/research', async (c) => c.json({ report: await readReport(), library: await listReports() }));
app.get('/api/research/:id', async (c) => {
  const report = await readReport(uuid.parse(c.req.param('id')));
  return report ? c.json(report) : c.json({ error: 'Report not found.' }, 404);
});
app.get('/api/research/:id/card.png', async (c) => {
  const report = await readReport(uuid.parse(c.req.param('id')));
  if (!report) return c.json({ error: 'Report not found.' }, 404);
  try {
    const png = await renderCard(report);
    return c.body(new Uint8Array(png), 200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=31536000, immutable' });
  } catch (error) {
    console.error('Research PNG rendering failed:', report.id, error);
    return c.json({ error: 'The server could not render the research card.' }, 500);
  }
});

/** Writes are allowed from the app's own origin only. */
app.post('/api/research', async (c) => {
  const origin = c.req.header('origin');
  if (origin && origin !== new URL(c.req.url).origin && !origin.startsWith('http://localhost') && !origin.startsWith('http://127.0.0.1')) {
    return c.json({ error: 'Open Token Pulse on its own origin.' }, 403);
  }
  const report = await createReport();
  return report ? c.json(report, 201) : c.json({ error: 'No snapshot yet.' }, 409);
});
app.post('/api/snapshots/refresh', async (c) => {
  const origin = c.req.header('origin');
  if (origin && origin !== new URL(c.req.url).origin && !origin.startsWith('http://localhost') && !origin.startsWith('http://127.0.0.1')) {
    return c.json({ error: 'Open Token Pulse on its own origin.' }, 403);
  }
  return c.json(await takeSnapshot());
});
app.get('/api/cron/snapshot', async (c) => {
  const secret = process.env.CRON_SECRET;
  if (secret && c.req.header('authorization') !== `Bearer ${secret}`) return c.json({ error: 'Unauthorized.' }, 401);
  return c.json(await takeSnapshot());
});

app.notFound((c) => c.json({ error: 'Route not found.' }, 404));
app.onError((error, c) => {
  if (error instanceof z.ZodError) return c.json({ error: 'Invalid Solana address or id.' }, 400);
  if (error instanceof NotFound) return c.json({ error: error.message }, 404);
  const status = error instanceof CoinGeckoError ? error.status : (error as { status?: number }).status;
  console.error(error);
  if (status === 429) return c.json({ error: 'CoinGecko rate limit reached. Try again in a minute.' }, 429);
  return c.json({ error: 'Unable to retrieve CoinGecko data. Try again shortly.' }, 502);
});
