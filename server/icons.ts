import { eq } from 'drizzle-orm';
import { address, createSolanaRpc, getAddressEncoder, getProgramDerivedAddress } from '@solana/kit';
import { LRUCache } from 'lru-cache';
import { coingeckoImage } from '../shared/icons.ts';
import { cg, solana } from './coingecko.ts';
import { db } from './db/client.ts';
import { tokens } from './db/schema.ts';

/**
 * Token icons. Every token gets one: the stored CoinGecko image, then CoinGecko's token record, then the token's
 * own onchain metadata (Token-2022 metadata extension or Metaplex), and a neutral monogram when none exists.
 * The browser is only sent to CoinGecko and two platform CDNs. Other images from a token's own metadata are read by
 * the server from a fixed host list (IPFS gateways, Arweave, Irys), checked as raster images and served from the app's origin, so the server never fetches an
 * internal address and the browser never contacts a host chosen by a token creator.
 */

/**
 * Image hosts the browser may load directly: CoinGecko, and the platform CDNs launchpad metadata points to most
 * (gmgn.ai refuses server requests). No host a token creator controls is on this list.
 */
export const iconHosts = ['coin-images.coingecko.com', 'assets.coingecko.com', 'assets.geckoterminal.com', 'gmgn.ai', 'pbs.twimg.com'];
/** Hosts the server may read token metadata and images from, to serve them from the app's own origin. */
export const proxyHosts = ['gateway.pinata.cloud', 'ipfs.filebase.io', 'gateway.irys.xyz', 'arweave.net'];
const proxySuffixes = ['.arweave.net', '.quicknode-ipfs.com'];
/** Public IPFS gateways that still serve content directly, tried in order. */
const ipfsGateways = ['https://gateway.pinata.cloud/ipfs/', 'https://ipfs.filebase.io/ipfs/'];
const cidPattern = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{50,})$/;

/** The IPFS path (CID and rest) of an `ipfs://` URI, a `/ipfs/CID` URL or a `CID.ipfs.host` URL. */
export function ipfsPath(value: string): string | null {
  if (value.startsWith('ipfs://')) {
    const path = value.slice(7).replace(/^ipfs\//, '');
    return cidPattern.test(path.split(/[/?#]/)[0]) ? path : null;
  }
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  const fromPath = url.pathname.match(/^\/ipfs\/([^/]+)(\/.*)?$/);
  if (fromPath && cidPattern.test(fromPath[1])) return fromPath[1] + (fromPath[2] ?? '');
  const sub = url.hostname.split('.ipfs.')[0];
  if (url.hostname.includes('.ipfs.') && cidPattern.test(sub)) return sub + (url.pathname === '/' ? '' : url.pathname);
  return null;
}

/**
 * Where an image or metadata URL may be read from. `direct`: a CoinGecko host the browser may load.
 * `proxy`: candidate https URLs on allowed hosts the server reads. Null: not allowed.
 */
export function iconSource(value: unknown): { direct: string } | { proxy: string[] } | null {
  if (typeof value !== 'string' || value.length > 512) return null;
  const text = value.trim().startsWith('ar://') ? `https://arweave.net/${value.trim().slice(5)}` : value.trim();
  const ipfs = ipfsPath(text);
  if (ipfs) return { proxy: ipfsGateways.map((gateway) => gateway + ipfs) };
  let url: URL;
  try { url = new URL(text); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  if (iconHosts.includes(host)) return { direct: coingeckoImage(url.toString()) };
  if (proxyHosts.includes(host) || proxySuffixes.some((suffix) => host.endsWith(suffix))) return { proxy: [url.toString()] };
  return null;
}

/** An image URL on a host the browser may load directly, or null. */
export function safeIconUrl(value: unknown): string | null {
  const source = iconSource(value);
  return source && 'direct' in source ? source.direct : null;
}

const metadataProgram = address('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s');
const rpcUrl = () => process.env.SOLANA_RPC_URL?.trim() || 'https://api.mainnet-beta.solana.com';

/** The metadata URI a mint declares onchain: the Token-2022 metadata extension, else the Metaplex account. */
async function metadataUri(mint: string): Promise<string | null> {
  const rpc = createSolanaRpc(rpcUrl());
  const account = await rpc.getAccountInfo(address(mint), { encoding: 'jsonParsed' }).send();
  const extensions = (account.value?.data as { parsed?: { info?: { extensions?: { extension: string; state?: { uri?: string } }[] } } } | undefined)?.parsed?.info?.extensions;
  const extension = extensions?.find((item) => item.extension === 'tokenMetadata')?.state?.uri;
  if (extension) return extension;
  const encoder = getAddressEncoder();
  const [pda] = await getProgramDerivedAddress({ programAddress: metadataProgram, seeds: ['metadata', encoder.encode(metadataProgram), encoder.encode(address(mint))] });
  const info = await rpc.getAccountInfo(pda, { encoding: 'base64' }).send();
  if (!info.value) return null;
  const bytes = Buffer.from(info.value.data[0], 'base64');
  // key (1), update authority (32), mint (32), then name, symbol and uri as u32-length strings.
  let offset = 65;
  const text = () => {
    if (offset + 4 > bytes.length) return '';
    const length = bytes.readUInt32LE(offset);
    offset += 4;
    const value = bytes.subarray(offset, Math.min(bytes.length, offset + length)).toString('utf8').replace(/\0+$/, '');
    offset += length;
    return value;
  };
  text();
  text();
  return text() || null;
}

/** GET on an allowed URL: no redirects, a size cap and a timeout. Null on any failure. */
async function fetchCapped(url: string, maxBytes: number, accept: string, timeout = 5000): Promise<{ type: string; body: Uint8Array } | null> {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(timeout), headers: { accept } }).catch(() => null);
  if (!response?.ok || !response.body) return null;
  if (Number(response.headers.get('content-length') ?? 0) > maxBytes) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.length; }
  return { type: (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase(), body };
}

/** Raster formats only: an SVG can carry script, so it is never served from the app's origin. */
export const imageTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']);
const sniff = (body: Uint8Array): string | null => {
  const hex = Buffer.from(body.subarray(0, 12)).toString('hex');
  if (hex.startsWith('89504e47')) return 'image/png';
  if (hex.startsWith('ffd8ff')) return 'image/jpeg';
  if (hex.startsWith('47494638')) return 'image/gif';
  if (hex.startsWith('52494646') && hex.slice(16, 24) === '57454250') return 'image/webp';
  if (hex.slice(8, 24) === '6674797061766966') return 'image/avif';
  return null;
};

const coverImages = new LRUCache<string, { uri: string | null }>({
  max: 128, maxSize: 8 * 1024 * 1024, sizeCalculation: ({ uri }) => (uri?.length ?? 0) + 64,
  ttl: 60 * 60 * 1000,
});

/** Embed stored, allowlisted PNG/JPEG artwork. A slow or absent CDN image leaves the cover's monogram. */
export async function coverIcon(value: string | null): Promise<string | null> {
  const url = safeIconUrl(value);
  if (!url) return null;
  const hit = coverImages.get(url);
  if (hit) return hit.uri;
  const file = await fetchCapped(url, 262144, 'image/png,image/jpeg', 1500).catch(() => null);
  const type = file ? sniff(file.body) : null;
  const uri = file && (type === 'image/png' || type === 'image/jpeg')
    ? `data:${type};base64,${Buffer.from(file.body).toString('base64')}` : null;
  coverImages.set(url, { uri }, uri ? undefined : { ttl: 60_000 });
  return uri;
}

/** The `image` a metadata JSON declares. */
async function metadataImage(uri: string): Promise<string | null> {
  const source = iconSource(uri);
  const candidates = !source ? [] : 'direct' in source ? [source.direct] : source.proxy;
  for (const url of candidates) {
    const file = await fetchCapped(url, 65536, 'application/json');
    if (!file) continue;
    try {
      const image = (JSON.parse(Buffer.from(file.body).toString('utf8')) as { image?: unknown }).image;
      return typeof image === 'string' ? image : null;
    } catch { return null; }
  }
  return null;
}

export type Icon = { redirect: string } | { type: string; body: Uint8Array };

/** Image bytes from allowed hosts, checked by their first bytes, at most 256 KB. */
async function iconFromUrl(value: string): Promise<Icon | null> {
  const source = iconSource(value);
  if (!source) return null;
  if ('direct' in source) return { redirect: source.direct };
  for (const url of source.proxy) {
    const file = await fetchCapped(url, 262144, 'image/png,image/jpeg,image/webp,image/gif,image/avif');
    const type = file ? sniff(file.body) : null;
    if (file && type && imageTypes.has(type)) return { type, body: file.body };
  }
  return null;
}

const resolved = new LRUCache<string, { icon: Icon | null }>({ max: 1000, maxSize: 64 * 1024 * 1024, sizeCalculation: (entry) => (entry.icon && 'body' in entry.icon ? entry.icon.body.length : 0) + 64, ttl: 6 * 3600000 });
const running = new Map<string, Promise<Icon | null>>();
let active = 0;
const waiting: (() => void)[] = [];
/** At most four lookups at once, so a page of icons does not flood the public RPC or gateways. */
async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (active >= 4) await new Promise<void>((resolve) => waiting.push(resolve));
  active++;
  try { return await task(); } finally { active--; waiting.shift()?.(); }
}

async function lookup(mint: string): Promise<Icon | null> {
  const database = await db();
  const [row] = await database.select({ image: tokens.image }).from(tokens).where(eq(tokens.mint, mint)).limit(1);
  const stored = safeIconUrl(row?.image);
  if (stored) return { redirect: stored };
  try {
    const token = await cg(`${solana}/tokens/${mint}`, {}, 24 * 3600000);
    const found = safeIconUrl(token?.data?.attributes?.image_url);
    if (found) {
      if (row) await database.update(tokens).set({ image: found }).where(eq(tokens.mint, mint));
      return { redirect: found };
    }
  } catch { /* CoinGecko has no record: try onchain metadata. */ }
  try {
    return await limited(async () => {
      const uri = await metadataUri(mint);
      const image = uri ? await metadataImage(uri) : null;
      return image ? await iconFromUrl(image) : null;
    });
  } catch {
    return null; // RPC or metadata host unavailable: the monogram stands in.
  }
}

/** The icon for a mint: a CoinGecko URL, image bytes from the token's own metadata, or null. */
export async function iconFor(mint: string): Promise<Icon | null> {
  const hit = resolved.get(mint);
  if (hit) return hit.icon;
  let task = running.get(mint);
  if (!task) {
    task = lookup(mint).catch(() => null).finally(() => running.delete(mint));
    running.set(mint, task);
  }
  const icon = await task;
  resolved.set(mint, { icon });
  return icon;
}

const palette = ['#27e38a', '#9b7bf0', '#e8b73a', '#46c6e8', '#f0566b', '#f08a3c'];

/** A self-contained SVG monogram. Only letters and digits reach the markup, so no symbol can inject anything. */
export function monogram(seed: string, label: string): string {
  const letters = (label.replace(/[^A-Za-z0-9]/g, '') || seed.replace(/[^A-Za-z0-9]/g, '')).slice(0, 2).toUpperCase() || '?';
  const color = palette[[...seed].reduce((sum, char) => sum + char.charCodeAt(0), 0) % palette.length];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="${color}" fill-opacity="0.16"/>`
    + `<text x="32" y="41" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="24" font-weight="700" fill="${color}">${letters}</text></svg>`;
}

/** The symbol stored for a mint, for the monogram. */
export async function storedSymbol(mint: string): Promise<string> {
  const database = await db();
  const [row] = await database.select({ symbol: tokens.symbol }).from(tokens).where(eq(tokens.mint, mint)).limit(1);
  return row?.symbol ?? '';
}
