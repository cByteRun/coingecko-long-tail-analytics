const baseUrl = 'https://pro-api.coingecko.com/api/v3';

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
    throw new Error('CoinGecko returned HTTP ' + response.status + ' for ' + path);
  }
  return response.json();
}

export async function getSolanaPools(page = 1, minVolume24h) {
  const response = await getCoinGecko('/onchain/pools/megafilter', {
    networks: 'solana',
    pool_created_hour_min: '12',
    pool_created_hour_max: '72',
    sort: 'pool_created_at_desc',
    page,
    ...(minVolume24h === undefined ? {} : { h24_volume_usd_min: String(minVolume24h) }),
  });
  return response.data;
}
