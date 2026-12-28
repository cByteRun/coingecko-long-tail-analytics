import { createHash } from 'node:crypto';
import type { Context, MiddlewareHandler } from 'hono';
import { LRUCache } from 'lru-cache';

/**
 * Request guards. They keep the CoinGecko key from being spent by other sites or scripts (the organizer's access
 * terms forbid sharing the key or working around its rate limits) and keep visitors' wallet addresses private.
 * See docs/ARCHITECTURE.md#security-and-privacy.
 */

/** Limits per client and per process. Not analytical parameters: they protect the API key and the server. */
export const limits = {
  wallet: { perMinute: 6, perDay: 60, globalPerDay: 2000 },
  icon: { perMinute: 240 },
  refresh: { perHour: 4 },
  /**
   * Monthly CoinGecko credits left for collection when visitors' live reads pause: the ceilings of Token Pulse (41,869)
   * and of Haircut (60,000), which shares the account. docs/ARCHITECTURE.md#budget.
   */
  creditsForCollection: 102000,
  /** Largest JSON body a write route reads. */
  body: 512,
};

const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * True when the request comes from the app's own page: no Origin header (same-origin GET, curl, server to server)
 * is checked by the caller where it matters, an Origin must match the request's own origin exactly, and
 * local development hosts match on the exact hostname, so `localhost.example.com` does not pass.
 */
export function sameOrigin(origin: string | undefined, requestUrl: string): boolean {
  if (!origin) return true;
  let parsed: URL;
  try { parsed = new URL(origin); } catch { return false; }
  if (parsed.origin === new URL(requestUrl).origin) return true;
  return parsed.protocol === 'http:' && localHosts.has(parsed.hostname);
}

/** A client key that never holds the raw IP address: a SHA-256 of the forwarded address. */
export function clientKey(c: Context): string {
  const forwarded = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || c.req.header('x-real-ip') || 'local';
  return createHash('sha256').update(forwarded).digest('hex').slice(0, 32);
}

/** Fixed-window counter. `take` returns false once the window is full. */
export class Limiter {
  private readonly counts: LRUCache<string, { n: number }>;
  private readonly max: number;
  constructor(max: number, windowMs: number) {
    this.max = max;
    this.counts = new LRUCache({ max: 20000, ttl: windowMs, ttlAutopurge: false, updateAgeOnGet: false });
  }
  take(key: string): boolean {
    const entry = this.counts.get(key);
    if (!entry) { this.counts.set(key, { n: 1 }); return true; }
    if (entry.n >= this.max) return false;
    entry.n++;
    return true;
  }
}

export const limiters = {
  walletMinute: new Limiter(limits.wallet.perMinute, 60000),
  walletDay: new Limiter(limits.wallet.perDay, 86400000),
  walletGlobal: new Limiter(limits.wallet.globalPerDay, 86400000),
  icon: new Limiter(limits.icon.perMinute, 60000),
  refresh: new Limiter(limits.refresh.perHour, 3600000),
};

/** Headers on every API response: no sniffing, no framing, no referrer, nothing executable. */
export const securityHeaders: MiddlewareHandler = async (c, next) => {
  await next();
  c.header('x-content-type-options', 'nosniff');
  c.header('referrer-policy', 'no-referrer');
  c.header('x-frame-options', 'DENY');
  c.header('cross-origin-resource-policy', 'same-origin');
  if (!c.res.headers.get('content-security-policy')) c.header('content-security-policy', "default-src 'none'; frame-ancestors 'none'");
};

/** CSP for the app page. Images only from the icon hosts; scripts, styles, fonts and requests only from the app. */
export function pageCsp(imageHosts: string[]): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${imageHosts.map((host) => `https://${host}`).join(' ')}`,
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}
