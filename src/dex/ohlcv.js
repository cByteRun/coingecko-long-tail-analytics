import { cached } from '../cache.js';
import { getCoinGecko, observed, solana } from '../coingecko.js';
const intervals = { '15m': ['minute', 15], '1h': ['hour', 1], '4h': ['hour', 4], '1d': ['day', 1] };
export function candles(address, interval) {
  return cached('ohlcv:' + address + ':' + interval, async () => {
    const [timeframe, aggregate] = intervals[interval];
    const endpoint = solana + '/pools/' + address + '/ohlcv/' + timeframe;
    const { data } = await getCoinGecko(endpoint, { aggregate, currency: 'usd', limit: 90, include_empty_intervals: false });
    return { asOf: observed(), endpoint, step: { minute: 60, hour: 3600, day: 86400 }[timeframe] * aggregate,
      candles: data.attributes.ohlcv_list.sort((a, b) => a[0] - b[0]) };
  });
}
