// Freeze upstream replies for the audit panel. This collector never opens the application database.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { cgUncached, CoinGeckoError, solana, sourceMode } from '../server/coingecko.ts';

type Query = Record<string, number | string>;
type RequestSpec = { id: string; path: string; query: Query };
const directory = new URL('../validation/source-audit/', import.meta.url);
const read = (name: string) => readFileSync(new URL(name, directory));
const sha256 = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');
function freeze(name: string, value: unknown) {
  const bytes = JSON.stringify(value) + '\n';
  const digest = sha256(bytes);
  const file = `${name}-${digest}.json`;
  writeFileSync(new URL(file, directory), bytes, { flag: 'wx' });
  return { file, digest };
}

const previous = JSON.parse(read('control-lock.json').toString()) as { pools: { mint: string; pool: string }[] };
const include = 'base_token,quote_token,dex';
const spec = (id: string, path: string, query: Query = {}): RequestSpec => ({ id, path, query });
const discovery = [
  ...Array.from({ length: 5 }, (_, index) => spec(`trending/${index + 1}`, `${solana}/trending_pools`, { include, page: index + 1, duration: '24h' })),
  ...Array.from({ length: 5 }, (_, index) => spec(`new/${index + 1}`, `${solana}/new_pools`, { include, page: index + 1 })),
  ...[[24, 48], [168, 192], [720, 744], [2160, 2184]].flatMap(([min, max]) => [1, 2].map((page) =>
    spec(`launch/${min}/${page}`, '/onchain/pools/megafilter', {
      networks: 'solana', include, page, pool_created_hour_min: min, pool_created_hour_max: max, sort: 'pool_created_at_desc',
    }))),
];
const requestsFor = (pools: { mint: string; pool: string }[]) => [
  ...discovery,
  spec('pinned', `${solana}/pools/multi/${pools.map(({ pool }) => pool).join(',')}`, { include }),
  ...pools.flatMap(({ mint, pool }) => [
    spec(`pool-list/${mint}`, `${solana}/tokens/${mint}/pools`, { include, page: 1 }),
    spec(`info/${mint}`, `${solana}/tokens/${mint}/info`),
    spec(`holders/${mint}`, `${solana}/tokens/${mint}/holders_chart`, { days: 1 }),
    spec(`top-holders/${mint}`, `${solana}/tokens/${mint}/top_holders`, { holders: 10 }),
    spec(`trades/${pool}`, `${solana}/pools/${pool}/trades`),
    spec(`events/${pool}`, `${solana}/pools/${pool}/liquidity_events`),
    spec(`ohlcv/${pool}`, `${solana}/pools/${pool}/ohlcv/hour`, { aggregate: 1, limit: 72, currency: 'usd' }),
  ]),
];

const caseBaseline = process.argv[2] === '--cases';
const lockName = caseBaseline ? undefined : process.argv[2];
const caseDirectory = new URL('../validation/cases/', import.meta.url);
const caseInputs = caseBaseline ? readdirSync(caseDirectory).filter((name) => name.endsWith('.json')).sort().map((file) => {
  const bytes = readFileSync(new URL(file, caseDirectory));
  const { token: { mint, pool } } = JSON.parse(bytes.toString()) as { token: { mint: string; pool: string } };
  return { file, digest: sha256(bytes), mint, pool };
}) : [];
const casePools = [...new Map(caseInputs.map(({ mint, pool }) => [pool, { mint, pool }])).values()];
const horizon = Number(process.argv[3]);
const windows: Record<number, number> = { 5: 2, 24: 12, 48: 12 };
let lock;
if (lockName) {
  const match = /^panel-lock-([a-f0-9]{64})\.json$/.exec(lockName);
  if (!match || sha256(read(lockName)) !== match[1]) throw new Error('Lock filename and SHA-256 disagree.');
  lock = JSON.parse(read(lockName).toString());
  if (!/^panel-baseline-[a-f0-9]{64}\.json$/.test(lock.baseline.file)
      || sha256(read(lock.baseline.file)) !== lock.baseline.digest) {
    throw new Error('Baseline SHA-256 mismatch.');
  }
  if (lock.protocol.file !== 'panel-protocol.json' || sha256(read(lock.protocol.file)) !== lock.protocol.digest) {
    throw new Error('Protocol SHA-256 mismatch.');
  }
  if (lock.mode !== sourceMode()) throw new Error('The follow-up must use the registered source mode.');
  if (!Object.hasOwn(lock.windows, horizon)) throw new Error('Pass a registered horizon.');
}
const startedAt = new Date().toISOString();
const due = lock ? Date.parse(lock.asOf) + horizon * 3600000 : null;
const deadline = due === null ? null : due + lock.windows[horizon] * 3600000;
if (due !== null && (Date.parse(startedAt) < due || Date.parse(startedAt) > deadline!)) {
  throw new Error(`Horizon window is ${new Date(due).toISOString()} to ${new Date(deadline!).toISOString()}.`);
}
const pools = caseBaseline ? casePools : previous.pools;
const requests: RequestSpec[] = lock?.requests ?? (caseBaseline
  ? Array.from({ length: Math.ceil(pools.length / 5) }, (_, index) =>
      spec(`pinned/${index + 1}`, `${solana}/pools/multi/${pools.slice(index * 5, index * 5 + 5).map(({ pool }) => pool).join(',')}`, { include }))
  : requestsFor(pools));
if (requests.some(({ path }) => !path.startsWith(`${solana}/`) && path !== '/onchain/pools/megafilter')) {
  throw new Error('The panel accepts public Solana market endpoints only.');
}
const results = await Promise.all(requests.map(async (request) => {
  const requestedAt = new Date().toISOString();
  try {
    const body: unknown = await cgUncached(request.path, request.query);
    return { ...request, requestedAt, receivedAt: new Date().toISOString(), body };
  } catch (error) {
    if (!(error instanceof CoinGeckoError)) throw error;
    return { ...request, requestedAt, receivedAt: new Date().toISOString(), status: error.status };
  }
}));
const asOf = new Date().toISOString();
if (deadline !== null && Date.parse(asOf) > deadline) throw new Error('Capture finished outside its registered window.');
if (!results.some((result) => 'body' in result && result.body != null)) {
  throw new Error(`No successful CoinGecko replies (HTTP statuses: ${[...new Set(results.flatMap((result) => 'status' in result ? [result.status] : []))].join(', ')}).`);
}
const batch = freeze(lock ? `panel-h${horizon}` : 'panel-baseline', {
  schema: 1, source: 'CoinGecko', mode: sourceMode(), startedAt, asOf, lock: lockName ?? null,
  horizon: lock ? horizon : null, results,
});
console.log(batch);
if (!lock) {
  const protocol = 'panel-protocol.json';
  console.log(freeze('panel-lock', {
    schema: 1, mode: sourceMode(), asOf, baseline: batch, windows, pools, requests,
    ...(caseBaseline ? { caseInputs } : {}),
    protocol: { file: protocol, digest: sha256(read(protocol)) },
  }));
}
