import { getCoinGecko } from '../src/coingecko.js';
import { getSolanaPools } from '../src/dex/megafilter.js';

const step = 15 * 60;
const windowLength = 24 * step;
const asOf = Math.floor(Date.now() / 1000 / step) * step;
const activeOnly = process.argv.includes('--active');
const minVolume24h = activeOnly ? 500 : undefined;
const firstPage = await getSolanaPools(1, minVolume24h);
const secondPage = firstPage.length === 20 ? await getSolanaPools(2, minVolume24h) : [];
const poolEntries = [...firstPage, ...secondPage].map(({ attributes }) => [
  attributes.address,
  Math.floor(Date.parse(attributes.pool_created_at) / 1000 / step) * step,
]);
const uniquePools = new Map(poolEntries);

function windowVolume(candles, start) {
  let total = 0;
  for (let t = start; t < start + windowLength; t += step) {
    const volume = candles.get(t);
    if (!Number.isFinite(volume) || volume < 0) return null;
    total += volume;
  }
  return total;
}

async function checkPool(address, start) {
  try {
    const { data } = await getCoinGecko(
      '/onchain/networks/solana/pools/' + encodeURIComponent(address) + '/ohlcv/minute',
      {
        aggregate: '15',
        currency: 'usd',
        include_empty_intervals: 'true',
        limit: '300',
        before_timestamp: String(asOf - 1),
      },
    );
    const candles = new Map(data.attributes.ohlcv_list.map(([t, , , , , volume]) => [t, volume]));
    return {
      initial: start + windowLength <= asOf - windowLength ? windowVolume(candles, start) : null,
      prior: windowVolume(candles, asOf - 2 * windowLength),
      recent: windowVolume(candles, asOf - windowLength),
    };
  } catch (error) {
    return { error: error.message };
  }
}

const entries = [...uniquePools];
const results = [];
for (let offset = 0; offset < entries.length; offset += 4) {
  const batch = entries.slice(offset, offset + 4);
  results.push(...await Promise.all(batch.map(([address, start]) => checkPool(address, start))));
}

const retrieved = results.filter(({ error }) => !error);
const launchPair = retrieved.filter(({ initial, recent }) => initial !== null && recent !== null);
const recentPair = retrieved.filter(({ prior, recent }) => prior !== null && recent !== null);
console.log(JSON.stringify({
  asOf: new Date(asOf * 1000).toISOString(),
  sampleFilter: activeOnly ? '24h volume >= $500' : 'no volume filter',
  pools: results.length,
  ohlcvResponses: retrieved.length,
  launchAndRecentWindowsComplete: launchPair.length,
  launchAndRecentWindowsWithBaselineAtLeast500: launchPair.filter(({ initial }) => initial >= 500).length,
  twoRecentWindowsComplete: recentPair.length,
  twoRecentWindowsWithBaselineAtLeast500: recentPair.filter(({ prior }) => prior >= 500).length,
  failedRequests: results.length - retrieved.length,
}, null, 2));
