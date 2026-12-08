import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { getSolanaPools } from './coingecko.mjs';

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
]);

let latestPools;
let fetchedAt = 0;
let pending;
async function loadPools() {
  if (latestPools && Date.now() - fetchedAt < 60_000) return latestPools;
  pending ??= getSolanaPools().then((pools) => {
    fetchedAt = Date.now();
    latestPools = {
      asOf: new Date(fetchedAt).toISOString(),
      pools: pools.map(({ attributes: pool }) => ({
        address: pool.address,
        name: pool.name,
        reserve: pool.reserve_in_usd,
        volume: pool.volume_usd?.h24,
      })),
    };
    return latestPools;
  }).finally(() => { pending = undefined; });
  return pending;
}

const server = createServer(async (request, response) => {
  const path = request.url?.split('?')[0];
  if (request.method !== 'GET') {
    response.writeHead(405, { Allow: 'GET' }).end();
    return;
  }

  if (path === '/api/pools') {
    try {
      const sample = await loadPools();
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(sample));
    } catch (error) {
      console.error(error.message);
      response.writeHead(502, { 'Content-Type': 'application/json' })
        .end(JSON.stringify({ error: 'CoinGecko request failed. See the terminal for details.' }));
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

server.listen(4173, '127.0.0.1', () => {
  console.log('Local preview: http://127.0.0.1:4173');
});
