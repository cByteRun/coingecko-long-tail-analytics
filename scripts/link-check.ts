/**
 * pnpm validate:links [api-url] — check that every external link Token Pulse offers for the newest snapshot opens the
 * token's own page. Reads the token list from a running server (default http://localhost:8787/api/tokens), so it never
 * opens the database. Each main pool is looked up in CoinGecko `onchain/networks/solana/pools/multi` (GeckoTerminal
 * serves the same pool index): the pool must exist and its base or quote token must be the mint, or the GeckoTerminal
 * link would show another asset. Solscan links need a valid mint address. Exit code 1 on any failure.
 * docs/VALIDATION_CASES.md#external-links.
 */
import { cg, solana } from '../server/coingecko.ts';
import { isSolanaAddress, tokenLinks } from '../shared/links.ts';

const api = process.argv[2] ?? `http://localhost:${process.env.API_PORT ?? 8787}/api/tokens`;
const response = await fetch(api);
if (!response.ok) throw new Error(`${api} answered ${response.status}. Start the server first.`);
const { tokens, meta } = await response.json() as { tokens: { mint: string; pool: string | null; symbol: string }[]; meta: { asOf: string | null } };

const failures: string[] = [];
const noPool = tokens.filter((token) => !tokenLinks(token.mint, token.pool)[0].href);
const badMint = tokens.filter((token) => !isSolanaAddress(token.mint));
for (const token of noPool) failures.push(`${token.symbol} ${token.mint}: no valid pool (${token.pool ?? 'none'})`);
for (const token of badMint) failures.push(`${token.symbol} ${token.mint}: mint is not a Solana address`);

const withPool = tokens.filter((token) => isSolanaAddress(token.pool));
let found = 0, matched = 0;
for (let i = 0; i < withPool.length; i += 30) {
  const batch = withPool.slice(i, i + 30);
  const body = await cg<{ data?: { attributes: { address: string }; relationships?: Record<string, { data?: { id?: string } }> }[] }>(
    `${solana}/pools/multi/${batch.map((token) => token.pool).join(',')}`, {}, 60_000);
  const pools = new Map((body.data ?? []).map((pool) => [pool.attributes.address, pool]));
  for (const token of batch) {
    const pool = pools.get(token.pool!);
    if (!pool) { failures.push(`${token.symbol} ${token.mint}: pool ${token.pool} not on GeckoTerminal`); continue; }
    found++;
    const sides = ['base_token', 'quote_token'].map((side) => pool.relationships?.[side]?.data?.id?.replace(/^solana_/, ''));
    if (sides.includes(token.mint)) matched++;
    else failures.push(`${token.symbol} ${token.mint}: pool ${token.pool} trades ${sides.join('/')}, not this mint`);
  }
}

console.log(`Snapshot ${meta.asOf ?? 'none'}: ${tokens.length} tokens.`);
console.log(`GeckoTerminal: ${found} of ${withPool.length} pools found, ${matched} of ${found} trade the token's own mint; ${noPool.length} tokens without a valid pool (button disabled).`);
console.log(`Solscan: ${tokens.length - badMint.length} of ${tokens.length} mints are valid addresses.`);
if (failures.length) {
  console.log(`\n${failures.length} problems:\n${failures.slice(0, 50).join('\n')}`);
  process.exitCode = 1;
} else console.log('Every offered link resolves to the token\'s own page.');
