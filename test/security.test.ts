import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Security and privacy invariants. The CoinGecko key stays on the server and out of Git, other sites cannot spend
 * it, and a visitor's wallet address is never returned, logged, cached under its own value or placed in a URL.
 * Network and database are mocked: these tests make no external call.
 */

// A real, public exchange address used as test input only.
const address = 'H8BgJgae6qhMtf7BM2JtddywSQt11WdxHHxkGLNX5hss';
const coingecko = vi.hoisted(() => ({ calls: [] as string[], uncached: [] as string[], fail: null as null | { status: number; message: string } }));

vi.mock('../server/coingecko.ts', async (original) => {
  const actual = await original<typeof import('../server/coingecko.ts')>();
  return {
    ...actual,
    sourceMode: () => 'pro',
    cg: async (path: string) => { coingecko.calls.push(path); throw new actual.CoinGeckoError(404, 'not mocked'); },
    cgUncached: async (path: string) => {
      coingecko.uncached.push(path);
      if (coingecko.fail) throw new actual.CoinGeckoError(coingecko.fail.status, coingecko.fail.message);
      return { data: { attributes: {
        wallet_address: address, total_value_usd: '1500', total_holdings: 2,
        balances: [
          { network: 'solana', address: '11111111111111111111111111111111', token_type: 'native', name: 'SOL', symbol: 'SOL', value_usd: '1000', total_reserve_in_usd: null, h24_price_change_percentage: '1' },
          { network: 'solana', address: 'GPXLwgZLEfK2ZbujQVZFkkjCmvB9tPVWMoYQeLHHUNXZ', token_type: 'spl', name: 'Thin', symbol: 'THIN', value_usd: '500', total_reserve_in_usd: '20', h24_price_change_percentage: '0' },
        ],
      } } };
    },
  };
});
vi.mock('../server/store.ts', async (original) => ({
  ...(await original<typeof import('../server/store.ts')>()),
  latestSnapshot: async () => null,
  meta: async () => ({ asOf: null, source: 'pro', snapshots: 0, collecting: false, methodology: 'test' }),
}));

const { app } = await import('../server/app.ts');
const { sameOrigin, pageCsp } = await import('../server/security.ts');
const { safeIconUrl, iconSource, imageTypes, monogram, iconHosts } = await import('../server/icons.ts');

let ip = 0;
const walletRequest = (body: string, headers: Record<string, string> = {}) => app.request('http://app.test/api/wallet', {
  method: 'POST', body, headers: { 'content-type': 'application/json', origin: 'http://app.test', 'x-forwarded-for': `10.0.0.${++ip}`, ...headers },
});
const logs: string[] = [];

beforeEach(() => {
  logs.length = 0;
  coingecko.calls.length = 0;
  coingecko.uncached.length = 0;
  coingecko.fail = null;
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { logs.push(args.map((arg) => (arg instanceof Error ? `${arg.message} ${arg.stack}` : String(arg))).join(' ')); });
  }
});
afterEach(() => { vi.restoreAllMocks(); delete process.env.VERCEL; });

describe('wallet privacy', () => {
  it('returns the check without the address and logs nothing that contains it', async () => {
    const response = await walletRequest(JSON.stringify({ address: `https://solscan.io/account/${address}` }));
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain(address);
    expect(JSON.parse(text).totals.baseUsd).toBe(1000);
    expect(logs.join('\n')).not.toContain(address);
  });

  it('never sends the wallet request through the shared response cache', async () => {
    const fresh = '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1';
    await walletRequest(JSON.stringify({ address: fresh }));
    expect(coingecko.uncached.some((path) => path.includes(fresh))).toBe(true);
    expect(coingecko.calls.some((path) => path.includes(fresh))).toBe(false);
  });

  it('answers a repeat from its own cache without calling CoinGecko again', async () => {
    const other = 'FWznbcNXWQuHTawe9RxvQ2LdCENssh12dsznf4RiouN5';
    await walletRequest(JSON.stringify({ address: other }));
    await walletRequest(JSON.stringify({ address: other }));
    expect(coingecko.uncached.filter((path) => path.includes(other))).toHaveLength(1);
  });

  it('keeps the address out of the response and logs when CoinGecko fails', async () => {
    const fresh = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
    coingecko.fail = { status: 500, message: `CoinGecko 500 for /onchain/wallets/${fresh}/balances` };
    const response = await walletRequest(JSON.stringify({ address: fresh }));
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain(fresh);
    expect(logs.join('\n')).not.toContain(fresh);
  });

  it('keeps the address out of the page URL: the client sends it in a POST body', () => {
    const client = readFileSync('web/src/lib/api.ts', 'utf8');
    expect(client).toMatch(/fetch\('\/api\/wallet', \{ method: 'POST'/);
    const screen = readFileSync('web/src/screens/Wallet.tsx', 'utf8');
    expect(screen).not.toMatch(/useParams|searchParams|localStorage|sessionStorage/);
    expect(readFileSync('web/src/lib/wallet.ts', 'utf8')).not.toMatch(/localStorage|sessionStorage|signTransaction|signMessage|signAndSend/);
  });
});

describe('API key protection', () => {
  it('accepts JSON only, so other sites cannot post without a failing CORS preflight', async () => {
    const response = await walletRequest(JSON.stringify({ address }), { 'content-type': 'text/plain' });
    expect(response.status).toBe(415);
    expect(coingecko.uncached).toHaveLength(0);
  });

  it('rejects other origins, including look-alike local hosts', async () => {
    for (const origin of ['https://evil.example', 'http://localhost.evil.example', 'http://127.0.0.1.evil.example', 'null']) {
      expect((await walletRequest(JSON.stringify({ address }), { origin })).status).toBe(403);
    }
    expect(sameOrigin('http://localhost:5173', 'http://app.test/api/wallet')).toBe(true);
    expect(sameOrigin('http://app.test', 'http://app.test/api/wallet')).toBe(true);
    expect(sameOrigin('https://app.test', 'http://app.test/api/wallet')).toBe(false);
  });

  it('limits wallet checks per connection', async () => {
    const headers = { 'x-forwarded-for': '10.9.9.9' };
    const statuses = [];
    for (let i = 0; i < 8; i++) statuses.push((await walletRequest(JSON.stringify({ address: 'hello' }), headers)).status);
    expect(statuses.slice(0, 6).every((status) => status === 400)).toBe(true);
    expect(statuses.slice(6)).toEqual([429, 429]);
  });

  it('rejects oversized bodies', async () => {
    expect((await walletRequest(JSON.stringify({ address: 'x'.repeat(600) }))).status).toBe(413);
  });

  it('lets no visitor trigger collection on a hosted deployment, and needs a cron secret there', async () => {
    process.env.VERCEL = '1';
    expect((await app.request('http://app.test/api/snapshots/refresh', { method: 'POST' })).status).toBe(403);
    const secret = process.env.CRON_SECRET;
    delete process.env.CRON_SECRET;
    expect((await app.request('http://app.test/api/cron/snapshot')).status).toBe(503);
    if (secret) process.env.CRON_SECRET = secret;
  });

  it('sends protective headers on API responses', async () => {
    const response = await walletRequest('{}');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(response.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});

describe('repository hygiene', () => {
  const tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\0').filter(Boolean);

  it('commits no CoinGecko key, database URL or secret', () => {
    const offenders = tracked.filter((file) => !/\.(png|jpe?g|gif|webp|ttf|woff2?|ico)$/i.test(file)).filter((file) => {
      let text = '';
      try { text = readFileSync(file, 'utf8'); } catch { return false; }
      return /CG-[A-Za-z0-9]{16,}/.test(text) || /postgres(ql)?:\/\/[^\s'"`]+:[^\s'"`@]+@/.test(text);
    });
    expect(offenders).toEqual([]);
  });

  it('ignores local secrets and data, and ships an example file with empty secrets', () => {
    expect(tracked).not.toContain('.env');
    expect(tracked.some((file) => file.startsWith('data/'))).toBe(false);
    const ignore = readFileSync('.gitignore', 'utf8').split('\n');
    expect(ignore).toContain('.env');
    expect(ignore).toContain('/data/');
    const example = readFileSync('.env.example', 'utf8');
    for (const name of ['COINGECKO_API', 'DATABASE_URL', 'CRON_SECRET']) expect(example).toMatch(new RegExp(`^${name}=$`, 'm'));
  });

  it('keeps the key on the server: browser code reads no environment and calls no CoinGecko host', () => {
    const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'web/src'], { encoding: 'utf8' }).split('\n').filter((file) => /\.tsx?$/.test(file));
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/process\.env|import\.meta\.env|COINGECKO|x-cg-pro-api-key|api\.coingecko\.com|pro-api\.coingecko\.com/);
    }
  });
});

describe('token icons', () => {
  it('sends the browser to CoinGecko and platform image CDNs only', () => {
    expect(safeIconUrl('https://coin-images.coingecko.com/coins/images/1/large/a.png')).not.toBeNull();
    expect(safeIconUrl('https://gmgn.ai/external-res/a.webp')).not.toBeNull();
    expect(safeIconUrl('https://arweave.net/abc')).toBeNull();
    expect(safeIconUrl('https://gateway.pinata.cloud/ipfs/bafkreiabp734j6csedtnqfyrpz22tuabnbufvcn2d56mt36utnggh6xu2u')).toBeNull();
  });

  it('maps CoinGecko images to the host that answers on IPv4 and IPv6', async () => {
    const { coingeckoImage } = await import('../shared/icons.ts');
    expect(coingeckoImage('https://coin-images.coingecko.com/coins/images/1/large/a.?1')).toBe('https://assets.coingecko.com/coins/images/1/large/a.?1');
    expect(safeIconUrl('https://coin-images.coingecko.com/coins/images/1/large/a.png')).toBe('https://assets.coingecko.com/coins/images/1/large/a.png');
    expect(coingeckoImage(null)).toBeNull();
  });

  it('reads creator-hosted images on the server from allowed hosts only', () => {
    const cid = 'bafkreiabp734j6csedtnqfyrpz22tuabnbufvcn2d56mt36utnggh6xu2u';
    expect(iconSource(`ipfs://${cid}`)).toEqual({ proxy: [`https://gateway.pinata.cloud/ipfs/${cid}`, `https://ipfs.filebase.io/ipfs/${cid}`] });
    expect(iconSource(`https://ipfs.io/ipfs/${cid}`)).toEqual(iconSource(`ipfs://${cid}`));
    expect(iconSource('https://arweave.net/abc')).toEqual({ proxy: ['https://arweave.net/abc'] });
    for (const bad of [
      'http://gmgn.ai/x.png', 'https://169.254.169.254/latest/meta-data', 'https://localhost/x.png', 'https://127.0.0.1/x.png',
      'https://10.0.0.1/ipfs/x', 'https://gmgn.ai.evil.example/x.png', 'https://user:pass@gmgn.ai/x', 'https://gmgn.ai:8443/x',
      'javascript:alert(1)', 'data:image/svg+xml,<svg onload=alert(1)>', 'file:///etc/passwd', 'https://evil.example/tracker.png',
      'https://lens.google.com/uploadbyurl?url=https://gmgn.ai/x.webp', 'ipfs://not-a-cid',
    ]) expect(iconSource(bad), bad).toBeNull();
  });

  it('serves raster images only from the app origin, never SVG', () => {
    expect(imageTypes.has('image/svg+xml')).toBe(false);
    expect([...imageTypes].every((type) => /^image\/(png|jpeg|webp|gif|avif)$/.test(type))).toBe(true);
  });

  it('draws monograms that no symbol can inject markup into', () => {
    const svg = monogram('mint', '<script>alert(1)</script>"&');
    expect(svg).not.toMatch(/<script|onload|&|"&/);
    expect(svg).toContain('>SC<');
  });

  it('allows page images from the icon hosts only', () => {
    const csp = pageCsp(iconHosts);
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain('https://coin-images.coingecko.com');
    expect(csp).not.toMatch(/arweave|pinata|filebase/);
    expect(csp).not.toMatch(/img-src[^;]*https:(\s|;|$)/);
    expect(csp.split('; ').find((directive) => directive.startsWith('img-src '))).toContain('blob:');
    const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
    expect(vercel.headers[0].headers.find((h: { key: string }) => h.key === 'Content-Security-Policy').value).toBe(csp);
  });
});
