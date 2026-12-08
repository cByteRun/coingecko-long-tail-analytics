import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { getSolanaPools, solanaPoolsPath, solanaPoolSelection } from '@long-tail/coingecko';

const directory = new URL('../../../data/', import.meta.url);
const snapshotFile = new URL('solana-pools.json', directory);

function numberOrNull(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function normalizePool({ attributes, relationships }) {
  if (typeof attributes?.address !== 'string' || !attributes.address) {
    throw new Error('CoinGecko returned a pool without its address.');
  }
  return {
    address: attributes.address,
    name: attributes.name ?? null,
    dexId: relationships?.dex?.data?.id ?? null,
    baseTokenId: relationships?.base_token?.data?.id ?? null,
    quoteTokenId: relationships?.quote_token?.data?.id ?? null,
    createdAt: attributes.pool_created_at ?? null,
    reserveUsd: numberOrNull(attributes.reserve_in_usd),
    baseTokenPriceUsd: numberOrNull(attributes.base_token_price_usd),
    volumeUsd: {
      h1: numberOrNull(attributes.volume_usd?.h1),
      h6: numberOrNull(attributes.volume_usd?.h6),
      h24: numberOrNull(attributes.volume_usd?.h24),
    },
    priceChangePct: {
      h1: numberOrNull(attributes.price_change_percentage?.h1),
      h6: numberOrNull(attributes.price_change_percentage?.h6),
      h24: numberOrNull(attributes.price_change_percentage?.h24),
    },
    trades24h: {
      buys: numberOrNull(attributes.transactions?.h24?.buys),
      sells: numberOrNull(attributes.transactions?.h24?.sells),
    },
  };
}

export async function readSnapshot() {
  try {
    return JSON.parse(await readFile(snapshotFile, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function fetchAndSaveSnapshot() {
  const pools = (await getSolanaPools()).map(normalizePool);
  const snapshot = {
    schemaVersion: 1,
    asOf: new Date().toISOString(),
    source: { provider: 'CoinGecko Onchain API', endpoint: solanaPoolsPath },
    selection: solanaPoolSelection,
    pools,
  };

  await mkdir(directory, { recursive: true });
  const temporaryFile = new URL('solana-pools-' + randomUUID() + '.tmp', directory);
  try {
    await writeFile(temporaryFile, JSON.stringify(snapshot, null, 2) + '\n', { flag: 'wx' });
    await rename(temporaryFile, snapshotFile);
  } catch (error) {
    await rm(temporaryFile, { force: true }).catch(() => {});
    throw error;
  }
  return snapshot;
}

let pendingRefresh;
export function refreshSnapshot() {
  pendingRefresh ??= fetchAndSaveSnapshot().finally(() => { pendingRefresh = undefined; });
  return pendingRefresh;
}
