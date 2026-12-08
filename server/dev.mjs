import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { readSnapshot, refreshSnapshot } from './snapshot.mjs';

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/api.js', ['api.js', 'text/javascript; charset=utf-8']],
]);

function sendJson(response, status, payload, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  }).end(JSON.stringify(payload));
}

const server = createServer(async (request, response) => {
  const path = request.url?.split('?')[0];

  if (path === '/api/pools/refresh') {
    if (request.method !== 'POST') {
      response.writeHead(405, { Allow: 'POST' }).end();
      return;
    }
    const origin = 'http://127.0.0.1:' + server.address().port;
    if (request.headers.origin && request.headers.origin !== origin
        && request.headers.origin !== origin.replace('127.0.0.1', 'localhost')) {
      sendJson(response, 403, { error: 'Open the dashboard locally to refresh the snapshot.' });
      return;
    }
    try {
      sendJson(response, 200, await refreshSnapshot());
    } catch (error) {
      console.error(error.message);
      if (error.status === 429) {
        const headers = error.retryAfter ? { 'Retry-After': error.retryAfter } : {};
        sendJson(response, 429, { error: 'CoinGecko rate limit reached. Try again later.' }, headers);
      } else {
        sendJson(response, 502, { error: 'Unable to refresh the snapshot. See the terminal for details.' });
      }
    }
    return;
  }

  if (request.method !== 'GET') {
    response.writeHead(405, { Allow: 'GET' }).end();
    return;
  }

  if (path === '/api/pools') {
    try {
      sendJson(response, 200, await readSnapshot());
    } catch (error) {
      console.error(error.message);
      sendJson(response, 500, { error: 'Unable to read the local snapshot. Refresh it to rebuild the JSON.' });
    }
    return;
  }

  const asset = assets.get(path);
  if (!asset) {
    response.writeHead(404).end();
    return;
  }

  try {
    const [file, mime] = asset;
    const body = await readFile(new URL('../public/' + file, import.meta.url));
    response.writeHead(200, { 'Content-Type': mime }).end(body);
  } catch {
    response.writeHead(500).end();
  }
});

server.listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () => {
  console.log('Local preview: http://127.0.0.1:' + server.address().port);
});
