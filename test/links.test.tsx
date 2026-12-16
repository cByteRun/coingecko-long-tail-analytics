import { readdirSync, readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { base58Length, coinGeckoCoin, geckoTerminalPool, isSolanaAddress, isTxSignature, manualCheck, solscanAccount, solscanToken, solscanTx, tokenLinks } from '../shared/links.ts';
import { controlsDir, readExpected, scoreControl } from '../server/controls.ts';
import { forwardDir } from '../server/forward.ts';
import { ExternalButtons, ExternalIcons } from '../web/src/components/external';

/**
 * External links, shared/links.ts. A link is offered only when it resolves to the token's own page: GeckoTerminal by the
 * main pool (never the mint-only token page, which 404s for tokens GeckoTerminal does not index), Solscan by a valid
 * mint, CoinGecko by a coin id. Coverage runs over every real token the repository holds: frozen cases, the controls'
 * recorded CoinGecko responses and every forward-test lock. `pnpm validate:links` checks the live snapshot online.
 */

const casesDir = new URL('../validation/cases/', import.meta.url);
const cases = readdirSync(casesDir).filter((name) => name.endsWith('.json')).map((name) => ({ name, ...JSON.parse(readFileSync(new URL(name, casesDir), 'utf8')) }));
const expected = readExpected();
const recordings = readdirSync(`${controlsDir}recordings`).filter((name) => name.endsWith('.json')).sort();
const locks = readdirSync(`${forwardDir}locks`).filter((name) => name.endsWith('.json'))
  .map((name) => JSON.parse(readFileSync(`${forwardDir}locks/${name}`, 'utf8')) as { id: string; tokens: { mint: string; pool: string; symbol: string }[] });

// Real addresses from the controls and a frozen case; the bad ones are made up.
const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const SOL = 'So11111111111111111111111111111111111111112';
const pumpMint = '5yRkPBvmENw8xZ8ckW2PhTsc4i9PDq1Qn9cwMJksETCH';
const pool = '52Kh39tk2Y6vSEg4L74vM67gBuh1ox2jp4MnPhrzcvPW';

const allLinked = (mint: string, poolAddress: string | null | undefined) => {
  const links = tokenLinks(mint, poolAddress);
  return links.every((link) => link.href && !link.missing);
};

describe('address checks', () => {
  it('accepts real 32-byte addresses and the system program', () => {
    for (const address of [JUP, SOL, pumpMint, pool, '11111111111111111111111111111111']) expect(isSolanaAddress(address), address).toBe(true);
  });
  it('rejects ids, other alphabets and lengths that would 404', () => {
    for (const bad of ['', 'solana_' + pool, pool.slice(0, 30), pool + 'A', 'O0Il' + pool.slice(4), `${pool} `, '0x' + 'ab'.repeat(16), null, undefined, 42])
      expect(isSolanaAddress(bad), String(bad)).toBe(false);
  });
  it('tells a 64-byte signature from an address', () => {
    const signature = '5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW';
    expect(base58Length(signature)).toBe(64);
    expect(isTxSignature(signature)).toBe(true);
    expect(isTxSignature(pool)).toBe(false);
    expect(solscanTx(signature)).toBe(`https://solscan.io/tx/${signature}`);
    expect(solscanTx('')).toBeNull();
    expect(solscanAccount('not-an-address')).toBeNull();
  });
});

describe('tokenLinks', () => {
  it('links the main pool on GeckoTerminal and the mint on Solscan', () => {
    const [gt, solscan] = tokenLinks(pumpMint, pool);
    expect(gt).toMatchObject({ key: 'gt', href: `https://www.geckoterminal.com/solana/pools/${pool}`, missing: null });
    expect(solscan).toMatchObject({ key: 'solscan', href: `https://solscan.io/token/${pumpMint}`, missing: null });
  });
  it('never falls back to the mint-only GeckoTerminal page: without a pool the link is unavailable and says to check by hand', () => {
    for (const missingPool of [null, undefined, '']) {
      const [gt] = tokenLinks(pumpMint, missingPool);
      expect(gt.href).toBeNull();
      expect(gt.missing).toContain(manualCheck);
    }
    expect(JSON.stringify(tokenLinks(pumpMint))).not.toContain('/solana/tokens/');
  });
  it('flags a malformed pool or mint instead of linking it', () => {
    expect(tokenLinks(pumpMint, 'solana_' + pool)[0]).toMatchObject({ href: null });
    expect(tokenLinks('solana_' + pumpMint, pool)[1]).toMatchObject({ href: null });
    expect(tokenLinks('solana_' + pumpMint, pool)[1].missing).toContain(manualCheck);
  });
  it('lists CoinGecko only with a coin id, and never as a disabled button', () => {
    expect(tokenLinks(JUP, pool).map((link) => link.key)).toEqual(['gt', 'solscan']);
    expect(tokenLinks(JUP, pool, 'jupiter-exchange-solana').at(-1)).toMatchObject({ key: 'cg', href: 'https://www.coingecko.com/en/coins/jupiter-exchange-solana' });
    expect(coinGeckoCoin('Bad Id')).toBeNull();
    expect(tokenLinks(JUP, pool, 'Bad Id').map((link) => link.key)).toEqual(['gt', 'solscan']);
  });
  it('builds every URL through the same checks', () => {
    expect(geckoTerminalPool(pool)).toBe(tokenLinks(pumpMint, pool)[0].href);
    expect(solscanToken(pumpMint)).toBe(tokenLinks(pumpMint, pool)[1].href);
  });
});

describe('link coverage on real tokens', () => {
  it.each(cases.map((c) => [c.name, c] as const))('frozen case %s links its token and pool', (_, c) => {
    expect(allLinked(c.token.mint, c.token.pool), c.token.symbol).toBe(true);
    if (c.evidence?.pool?.pool) expect(isSolanaAddress(c.evidence.pool.pool)).toBe(true);
  });

  it.each(recordings)('every control in %s has a main pool whose base token is the control, so both links open its page', (name) => {
    const recording = JSON.parse(readFileSync(`${controlsDir}recordings/${name}`, 'utf8'));
    for (const control of expected.controls) {
      const result = scoreControl(control, recording.responses[control.mint], expected.expect, Date.parse(recording.recordedAt));
      expect(result.pool, control.symbol).not.toBeNull();
      expect(allLinked(control.mint, result.pool), control.symbol).toBe(true);
    }
  });

  it('covers controls across venues, not a single DEX', () => {
    const recording = JSON.parse(readFileSync(`${controlsDir}recordings/${recordings.at(-1)}`, 'utf8'));
    const symbols = expected.controls.map((control) => control.symbol);
    expect(symbols).toEqual(expect.arrayContaining(['JUP', 'BONK', 'WIF', 'RAY', 'PYTH', 'JTO', 'POPCAT', 'ORCA']));
    const pools = expected.controls.map((control) => scoreControl(control, recording.responses[control.mint], expected.expect, Date.parse(recording.recordedAt)).pool);
    expect(new Set(pools).size).toBe(pools.length);
  });

  it.each(locks.map((lock) => [lock.id, lock] as const))('every token of forward lock %s has both links (100%%)', (_, lock) => {
    const broken = lock.tokens.filter((token) => !allLinked(token.mint, token.pool)).map((token) => `${token.symbol} ${token.mint}`);
    expect(broken).toEqual([]);
    expect(lock.tokens.length).toBeGreaterThan(0);
  });
});

describe('external link buttons', () => {
  const render = (node: React.ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>);

  it('draws live links when both resolve', () => {
    const html = render(<ExternalIcons mint={pumpMint} pool={pool} coingeckoId="solana" />);
    const labeled = render(<ExternalButtons mint={pumpMint} pool={pool} coingeckoId="solana" />);
    expect(html).toContain(`href="https://www.geckoterminal.com/solana/pools/${pool}"`);
    expect(html).toContain(`href="https://solscan.io/token/${pumpMint}"`);
    expect(html).toContain('href="https://www.coingecko.com/en/coins/solana"');
    for (const [icon, label] of [['geckoterminal', 'GeckoTerminal'], ['solscan', 'Solscan'], ['coingecko', 'CoinGecko']]) {
      const png = readFileSync(new URL(`../web/src/assets/providers/${icon}.png`, import.meta.url));
      expect(html.includes(`src="data:image/png;base64,${png.toString('base64')}"`), `${label} uses its bundled PNG`).toBe(true);
      expect(labeled).toContain(`class="hidden sm:inline">${label}</span>`);
      expect(html).not.toContain(`>${label}</span>`);
    }
    expect(html).not.toContain('aria-disabled');
  });
  it('draws GeckoTerminal disabled, with a reason, when the token has no pool', () => {
    for (const html of [render(<ExternalIcons mint={pumpMint} pool={null} />), render(<ExternalButtons mint={pumpMint} />)]) {
      expect(html).not.toContain('geckoterminal.com');
      expect(html).toMatch(/aria-disabled="true"[^>]*title="GeckoTerminal not available\. [^"]*Check the external link by hand\./);
      expect(html).toContain(`href="https://solscan.io/token/${pumpMint}"`);
    }
  });
});
