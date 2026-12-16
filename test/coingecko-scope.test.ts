import { afterEach, describe, expect, it, vi } from 'vitest';
import { cg, cgUncached, solana } from '../server/coingecko.ts';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('CoinGecko network scope', () => {
  it.each(['', 'test-analyst-key'])('blocks out-of-scope paths before transport (key: %j)', async (key) => {
    vi.stubEnv('COINGECKO_API', key);
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);

    await expect(cg('/onchain/networks/eth/trending_pools')).rejects.toMatchObject({ status: 400 });
    await expect(cg(`${solana}/../eth/trending_pools`)).rejects.toMatchObject({ status: 400 });
    await expect(cg('/onchain/pools/megafilter')).rejects.toMatchObject({ status: 400 });
    await expect(cg('/onchain/pools/megafilter', { networks: 'solana,eth' })).rejects.toMatchObject({ status: 400 });
    await expect(cgUncached('/onchain/wallets/11111111111111111111111111111111/balances', {
      networks: 'eth',
    })).rejects.toMatchObject({ status: 400 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps the public transport on the Solana path', async () => {
    vi.stubEnv('COINGECKO_API', '');
    const fetch = vi.fn().mockResolvedValue(Response.json({ data: [] }));
    vi.stubGlobal('fetch', fetch);

    await expect(cg(`${solana}/trending_pools`)).resolves.toEqual({ data: [] });
    expect(fetch).toHaveBeenCalledWith(
      new URL('https://api.geckoterminal.com/api/v2/networks/solana/trending_pools'),
      expect.objectContaining({ redirect: 'error' }),
    );
  });
});
