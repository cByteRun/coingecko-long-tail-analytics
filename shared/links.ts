/**
 * External links for a token, docs/ARCHITECTURE.md#external-links. One builder for every screen, so a link is either
 * one that resolves to the token's own page or it is not offered.
 *
 * - GeckoTerminal: the main pool page only. Every pool Token Pulse stores came from a CoinGecko onchain pools response,
 *   and GeckoTerminal serves the same pool index, so the page exists. A token page (`/solana/tokens/{mint}`) without a
 *   known pool 404s for tokens GeckoTerminal does not index, so there is no such fallback: without a pool the link is
 *   unavailable and says why.
 * - Solscan: the mint, when it is a valid Solana address (base58, 32 bytes).
 * - CoinGecko: the coin page, only when CoinGecko returned a coin id for the mint. Absent otherwise, never disabled.
 */

const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const index = new Map([...alphabet].map((char, i) => [char, i]));

/** Byte length of a base58 string, or null when it holds a character outside the alphabet. */
export function base58Length(value: string): number | null {
  if (!value) return null;
  const bytes: number[] = [];
  for (const char of value) {
    let carry = index.get(char);
    if (carry === undefined) return null;
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i] * 58;
      bytes[i] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  let zeros = 0;
  while (value[zeros] === '1') zeros++;
  return bytes.length + zeros;
}

/** A Solana account address: base58 that decodes to exactly 32 bytes. */
export const isSolanaAddress = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= 32 && value.length <= 44 && base58Length(value) === 32;

/** A Solana transaction signature: base58 that decodes to exactly 64 bytes. */
export const isTxSignature = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= 64 && value.length <= 88 && base58Length(value) === 64;

/** A CoinGecko coin id: lowercase slug. */
export const isCoinGeckoId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(value);

export const solscanToken = (mint: unknown) => (isSolanaAddress(mint) ? `https://solscan.io/token/${mint}` : null);
export const solscanAccount = (address: unknown) => (isSolanaAddress(address) ? `https://solscan.io/account/${address}` : null);
export const solscanTx = (signature: unknown) => (isTxSignature(signature) ? `https://solscan.io/tx/${signature}` : null);
export const geckoTerminalPool = (pool: unknown) => (isSolanaAddress(pool) ? `https://www.geckoterminal.com/solana/pools/${pool}` : null);
export const coinGeckoCoin = (id: unknown) => (isCoinGeckoId(id) ? `https://www.coingecko.com/en/coins/${id}` : null);

export type LinkKey = 'gt' | 'solscan' | 'cg';

export interface TokenLink {
  key: LinkKey;
  label: string;
  short: string;
  /** Null when the link cannot be checked to resolve: the button is drawn disabled with `missing` as its tooltip. */
  href: string | null;
  title: string;
  missing: string | null;
}

/** Interface copy for a link that cannot be offered. */
export const manualCheck = 'Check the external link by hand.';

/** The links of one token, in display order. GeckoTerminal and Solscan are always listed; CoinGecko only with an id. */
export function tokenLinks(mint: unknown, pool?: unknown, coingeckoId?: unknown): TokenLink[] {
  const gt = geckoTerminalPool(pool);
  const solscan = solscanToken(mint);
  const cg = coinGeckoCoin(coingeckoId);
  return [
    {
      key: 'gt', label: 'GeckoTerminal', short: 'Chart', href: gt,
      title: gt ? 'Main pool chart and trades on GeckoTerminal' : 'GeckoTerminal not available',
      missing: gt ? null : `${pool ? 'The stored pool address is not a valid Solana address.' : 'CoinGecko lists no main pool for this token, so there is no GeckoTerminal page to open.'} ${manualCheck}`,
    },
    {
      key: 'solscan', label: 'Solscan', short: 'Onchain', href: solscan,
      title: solscan ? 'Mint, holders and transfers on Solscan' : 'Solscan not available',
      missing: solscan ? null : `The mint is not a valid Solana address. ${manualCheck}`,
    },
    ...(cg ? [{ key: 'cg' as const, label: 'CoinGecko', short: 'Coin', href: cg, title: 'Coin page on CoinGecko', missing: null }] : []),
  ];
}

/** Public address of Haircut, the sale simulator split out of Token Pulse. Null until it is published. */
const haircutPublic: string | null = null;
/** Where the Quick Exit Check opens: the local copy next to a portless dev server, the public site otherwise. */
export const haircutUrl = (hostname: string) => (hostname === 'token-pulse.localhost' ? 'http://haircut.localhost:1355' : haircutPublic);
