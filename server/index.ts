import { snapshotInterval as interval } from './local-snapshot-config.ts';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { app } from './app.ts';
import { iconHosts } from './icons.ts';
import { pageCsp } from './security.ts';
import { latestSnapshot } from './store.ts';
import { holdText, quotaHold } from './quota.ts';
import { takeSnapshot } from './snapshot.ts';
import { warmReads } from './views/cached.ts';

const port = Number(process.env.PORT ?? process.env.API_PORT ?? 8787);
const dist = fileURLToPath(new URL('../web/dist', import.meta.url));

// Production build: static files and the SPA fallback. In development Vite serves the browser code.
const pageHeaders = { 'content-security-policy': pageCsp(iconHosts), 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY' };
app.use('/*', async (c, next) => {
  await next();
  if (!c.req.path.startsWith('/api/')) for (const [name, value] of Object.entries(pageHeaders)) c.header(name, value);
});
app.use('/*', serveStatic({ root: dist }));
app.get('*', async (c) => {
  try {
    const path = c.req.path;
    if (path.startsWith('/assets/') || path.startsWith('/fonts/')) return c.notFound();
    return c.html(await readFile(`${dist}/index.html`, 'utf8'), 200, { 'Cache-Control': 'no-cache' });
  } catch {
    return c.text('Run `pnpm build` or open the Vite dev server.', 404);
  }
});

serve({ fetch: app.fetch, port, hostname: process.env.HOST ?? '127.0.0.1' }, ({ port: bound }) => {
  console.log(`Token Pulse API on http://127.0.0.1:${bound}`);
});

let warmed = false;
async function tick() {
  try {
    const last = await latestSnapshot();
    if (last && Date.now() - last.asOf.getTime() < interval * 0.9) {
      // A restart keeps the snapshot but not the caches: compute the default screens once.
      if (!warmed) await warmReads();
      warmed = true;
      return;
    }
    const hold = await quotaHold();
    if (hold) {
      console.warn(holdText(hold));
      if (!warmed) await warmReads();
      warmed = true;
      return;
    }
    const result = await takeSnapshot();
    console.log(`Snapshot ${result.asOf}: ${result.tokens} tokens, ${result.transitions} transitions${result.errors.length ? `, ${result.errors.length} source errors` : ''}`);
    await warmReads();
    warmed = true;
  } catch (error) {
    console.error('Snapshot failed:', (error as Error).message);
  }
}
if (interval > 0) {
  console.log(`Local snapshots enabled every ${interval / 60000} minutes.`);
  void tick();
  setInterval(tick, Math.min(interval, 5 * 60000)).unref();
} else {
  console.log('Local snapshots disabled by SNAPSHOT_INTERVAL_MINUTES=0.');
  void warmReads();
}
