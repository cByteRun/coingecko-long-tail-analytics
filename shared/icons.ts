/**
 * CoinGecko serves the same image paths from two hosts. coin-images.coingecko.com publishes IPv6 addresses only
 * on some networks, where a browser without working IPv6 waits until the request times out; assets.coingecko.com
 * answers on both. Every stored or received CoinGecko image URL goes through this before use.
 */
export function coingeckoImage(url: string): string;
export function coingeckoImage(url: string | null | undefined): string | null;
export function coingeckoImage(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.replace(/^https:\/\/coin-images\.coingecko\.com\//, 'https://assets.coingecko.com/');
}

/** Milliseconds an avatar waits for an image before it moves to the next source. */
export const iconTimeoutMs = 6000;
