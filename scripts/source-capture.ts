// Collect public market evidence through the shared client, without touching the snapshot store.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { cgUncached, solana, sourceMode } from '../server/coingecko.ts';

const directory = new URL('../validation/source-audit/', import.meta.url);
const controls = JSON.parse(readFileSync(new URL('../validation/controls/expected.json', import.meta.url), 'utf8'));
const startedAt = new Date().toISOString();
const requests = [];
for (const { mint } of controls.controls) {
  const path = `${solana}/tokens/${mint}/pools`;
  const query = { include: 'base_token,dex', page: 1 };
  const requestedAt = new Date().toISOString();
  const body: unknown = await cgUncached(path, query);
  if (!Array.isArray((body as { data?: unknown } | null)?.data)) {
    throw new Error('CoinGecko response has no pool list.');
  }
  requests.push({ mint, path, query, requestedAt, receivedAt: new Date().toISOString(), body });
}
const bytes = JSON.stringify({ schema: 1, source: 'CoinGecko', mode: sourceMode(), startedAt, requests }) + '\n';
const digest = createHash('sha256').update(bytes).digest('hex');
const name = `${startedAt.replaceAll(':', '')}-${digest}.json`;
writeFileSync(new URL(name, directory), bytes, { flag: 'wx' });
console.log(name);
