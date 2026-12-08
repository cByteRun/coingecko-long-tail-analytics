const baseUrl = 'https://pro-api.coingecko.com/api/v3';

export const solanaPoolsPath = '/onchain/pools/megafilter';
export const solanaPoolSelection = Object.freeze({
  networks: 'solana',
  pool_created_hour_min: 12,
  pool_created_hour_max: 72,
  sort: 'pool_created_at_desc',
  page: 1,
});

export async function getCoinGecko(path, params) {
  const key = process.env.COINGECKO_API?.trim();
  if (!key) {
    throw new Error('Set COINGECKO_API in the local .env file.');
  }

  const url = new URL(baseUrl + path);
  url.search = new URLSearchParams(params).toString();
  const response = await fetch(url, {
    headers: { 'x-cg-pro-api-key': key },
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const error = new Error('CoinGecko returned HTTP ' + response.status + ' for ' + path);
    error.status = response.status;
    error.retryAfter = response.headers.get('retry-after');
    throw error;
  }
  return response.json();
}

export async function getSolanaPools(page = 1, minVolume24h) {
  const { data } = await getCoinGecko(solanaPoolsPath, {
    ...solanaPoolSelection,
    page,
    ...(minVolume24h === undefined ? {} : { h24_volume_usd_min: minVolume24h }),
  });
  if (!Array.isArray(data)) throw new Error('CoinGecko response is missing its pool list.');
  return data;
}
