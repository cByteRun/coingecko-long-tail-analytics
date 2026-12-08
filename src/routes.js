import { Router } from 'express';
import { market } from './market/history.js';
import { latestSnapshot, readReport } from './database.js';
import { refresh } from './scheduler.js';
import { poolDetails } from './dex/megafilter.js';
import { trendingPools } from './dex/trending.js';
import { newPools } from './dex/new-pools.js';
import { candles } from './dex/ohlcv.js';
import { launchSurvival } from './dex/survival.js';
import { inspectToken, priceReference } from './intelligence/security.js';
import { balances } from './wallet/balances.js';
import { exposure } from './wallet/exposure.js';
import { activity } from './wallet/activity.js';
import { createReport } from './media/recap.js';
import { interval, publicKey, reportId, reportInput, scanMode } from './validators.js';

export const api = Router();
api.use((request, response, next) => {
  response.set('Cache-Control', 'no-store');
  const origin = request.get('origin');
  if (request.method === 'POST' && origin &&
      origin !== (process.env.APP_ORIGIN || request.protocol + '://' + request.get('host'))) {
    return response.status(403).json({ error: 'Open the terminal on its own origin.' });
  }
  next();
});
api.get('/market', (_request, response) => response.json(market()));
api.get('/pools', (_request, response) => response.json(latestSnapshot()));
api.post('/pools/refresh', async (_request, response) => response.json(await refresh()));
api.get('/scan/:mode', async (request, response) => {
  const mode = scanMode.parse(request.params.mode);
  const sources = { scanner: () => market(), trending: trendingPools, new: newPools };
  response.json(await sources[mode]());
});
api.get('/survival', (_request, response) => response.json(launchSurvival()));
api.get('/pool/:address', async (request, response) => {
  const pool = await poolDetails(publicKey.parse(request.params.address));
  response.json({ pool, reference: await priceReference(pool) });
});
api.get('/pool/:address/candles', async (request, response) => {
  response.json(await candles(publicKey.parse(request.params.address), interval.parse(request.query.interval ?? '1h')));
});
api.get('/token/:mint', async (request, response) => response.json(await inspectToken(publicKey.parse(request.params.mint))));
api.get('/wallet/:address', async (request, response) => {
  const data = await balances(publicKey.parse(request.params.address));
  response.json({ ...data, ...exposure(data.positions) });
});
api.get('/wallet/:address/activity', async (request, response) => response.json(await activity(publicKey.parse(request.params.address))));
api.post('/reports', (request, response) => {
  const { sector, asOf } = reportInput.parse(request.body ?? {});
  const report = createReport(sector, asOf);
  return report ? response.status(201).json(report)
    : response.status(409).json({ error: 'This snapshot or sector is unavailable. Refresh the market view and try again.' });
});
api.get('/reports/:id', (request, response) => {
  const report = readReport(reportId.parse(request.params.id));
  return report ? response.json(report) : response.status(404).json({ error: 'Report not found.' });
});
api.use((_request, response) => response.status(404).json({ error: 'Route not found.' }));
api.use((error, _request, response, _next) => {
  if (error.name === 'ZodError') return response.status(400).json({ error: 'Invalid Solana address or query.' });
  const status = [400, 401, 403, 404, 413, 429, 503].includes(error.status) ? error.status : 502;
  const retry = error.headers?.get?.('retry-after');
  if (retry) response.set('Retry-After', retry);
  const message = {
    400: 'Invalid request.', 401: 'CoinGecko rejected the configured Pro API key. Check its credentials and plan.',
    403: 'Data unavailable for this endpoint or API plan.',
    404: 'No data found.', 413: 'Request is too large.', 429: 'CoinGecko rate limit reached. Try again later.',
    503: error.code === 'MISSING_COINGECKO_KEY' ? 'Set COINGECKO_API in the project .env and restart the server.'
      : 'CoinGecko is temporarily unavailable. Try refreshing again shortly.',
  }[status] ?? 'Unable to retrieve provider data. Try again shortly.';
  response.status(status).json({ error: message });
});
