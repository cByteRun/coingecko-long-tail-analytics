// Capture the locked addresses at the registered horizon. The offline Python audit grades the response.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { cgUncached, solana, sourceMode } from '../server/coingecko.ts';

const directory = new URL('../validation/source-audit/', import.meta.url);
const read = (name: string) => readFileSync(new URL(name, directory));
const sha = (body: Buffer) => createHash('sha256').update(body).digest('hex');
const bytes = read('control-lock.json');
const lockSha256 = sha(bytes);
if (!read('inputs.sha256').toString().split('\n').includes(`${lockSha256}  validation/source-audit/control-lock.json`)) {
  throw new Error('Control lock SHA-256 mismatch.');
}
const lock: {
  sourceFile: string; sourceSha256: string; horizons: number[]; asOf: string;
  graceHours: number; pools: { pool: string }[];
} = JSON.parse(bytes.toString());
if (!/^[0-9TZ.-]+-[a-f0-9]{64}\.json$/.test(lock.sourceFile) || sha(read(lock.sourceFile)) !== lock.sourceSha256) {
  throw new Error('Baseline capture SHA-256 mismatch.');
}
const horizon = Number(process.argv[2]);
if (!lock.horizons.includes(horizon)) throw new Error('Pass a registered horizon (24 or 48).');
const due = Date.parse(lock.asOf) + horizon * 3600000;
const deadline = due + lock.graceHours * 3600000;
const requestedAt = new Date().toISOString();
if (Date.parse(requestedAt) < due || Date.parse(requestedAt) > deadline) {
  throw new Error(`Capture window is ${new Date(due).toISOString()} to ${new Date(deadline).toISOString()}.`);
}
const prefix = `control-h${horizon}-`;
const requireFreshHorizon = () => {
  if (readdirSync(directory).some((name) => name.startsWith(prefix) && name.endsWith('.json'))) {
    throw new Error('Follow-up already captured.');
  }
};
requireFreshHorizon();
const path = `${solana}/pools/multi/${lock.pools.map(({ pool }) => pool).join(',')}`;
const query = { include: 'base_token,dex' };
const body: unknown = await cgUncached(path, query);
const receivedAt = new Date().toISOString();
if (Date.parse(receivedAt) > deadline) throw new Error('CoinGecko response arrived after the grade window.');
if (!Array.isArray((body as { data?: unknown } | null)?.data)) throw new Error('CoinGecko response has no pool list.');
const artifact = JSON.stringify({ lockSha256, horizon, requestedAt, receivedAt, mode: sourceMode(), path, query, body }) + '\n';
const digest = sha(Buffer.from(artifact));
const name = `${prefix}${digest}.json`;
requireFreshHorizon();
writeFileSync(new URL(name, directory), artifact, { flag: 'wx' });
console.log(`${digest}  validation/source-audit/${name}`);
