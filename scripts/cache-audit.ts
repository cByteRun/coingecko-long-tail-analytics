import type { PGlite } from '@electric-sql/pglite';
import { gzipSync } from 'node:zlib';
import type { CompactTokenIndex, TokenIndex } from '../shared/types.ts';

// This benchmark opens an embedded copy and dispatches requests in-process; it has no hosted target.
if (!process.env.PGLITE_DIR?.trim() || process.env.DATABASE_URL?.trim()) {
  throw new Error('Set PGLITE_DIR to a copy made while the owner was stopped and leave DATABASE_URL empty.');
}
const { app } = await import('../server/app.ts');
const { db } = await import('../server/db/client.ts');
const { $client } = (await db()) as unknown as { $client: PGlite };
try {
  const views = ['lite', 'compact'] as const;
  const results = [];

  for (const view of views) {
    const path = `/api/tokens?view=${view}`;
    const response = await app.request(path);
    if (!response.ok) throw new Error(`${path} returned HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    const body = JSON.parse(bytes.toString()) as TokenIndex | CompactTokenIndex;
    if (!body.meta.asOf || !body.tokens.length) throw new Error('The database copy has no token snapshot.');
    const etag = response.headers.get('etag');
    if (!etag) throw new Error(`${path} has no ETag`);
    const conditional = await app.request(path, { headers: { 'if-none-match': etag } });
    if (conditional.status !== 304) throw new Error(`${path} did not answer the conditional request with 304`);
    results.push({
      view, snapshotId: body.snapshotId, asOf: body.meta.asOf, tokens: body.tokens.length,
      jsonBytes: bytes.length, gzipBytes: gzipSync(bytes).length,
      browser: response.headers.get('cache-control'), edge: response.headers.get('cdn-cache-control'),
      conditionalStatus: conditional.status,
    });
  }

  const [lite, compact] = results;
  if (lite.snapshotId !== compact.snapshotId || lite.tokens !== compact.tokens) {
    throw new Error('Both projections must describe the same snapshot and token count.');
  }
  console.log(JSON.stringify({
    results,
    gzipSavingsPercent: Math.round((1 - compact.gzipBytes / lite.gzipBytes) * 1000) / 10,
  }, null, 2));
} finally {
  await $client.close();
}
