import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import type { Meta, TokenRow } from '../shared/types.ts';
import { forbidden } from '../server/copy/render.ts';
import { exitLevel, holdingRows, pickHoldings, summarize, walletAddress, type Balance } from '../server/wallet.ts';

// Synthetic, illustrative holdings: not a real wallet.
const address = 'H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS';
const mintA = 'BZLbGTNCSFfoth2GYDtwr7e4imWzpR5jqcUuGEwr646K';
const mintB = 'MNDEFzGvMt87ueuHvVU9VcTqsAP5b3fTGPsHuuPA5ey';
const mintC = '4LLbsb5ReP3yEtYzmXewyGjcir5uXtKFURtaEUVC2AHs';
const balance = (mint: string, value: number, reserve: number | null, type = 'spl'): Balance => ({
  address: mint, token_type: type, name: mint.slice(0, 4), symbol: mint.slice(0, 3), value_usd: String(value),
  total_reserve_in_usd: reserve == null ? null : String(reserve), h24_price_change_percentage: '1.5',
});
const info: Meta = { asOf: '2026-12-12T19:29:00.000Z', source: 'pro', snapshots: 1, collecting: false, methodology: m.version };
const row = (mint: string, state: TokenRow['state'], reserveUsd: number) =>
  ({ mint, symbol: mint.slice(0, 3), name: mint.slice(0, 4), image: null, state, code: state === 'Zombie' ? 'STATE_ZOMBIE' : 'STATE_ALIVE', score: 3, reason: 'Synthetic reason.', metrics: { reserveUsd } }) as unknown as TokenRow;

describe('Wallet Check lifecycle moves', () => {
  const picked = pickHoldings({ total_value_usd: '4000', total_holdings: 2, balances: [balance(mintA, 3000, 900000), balance(mintC, 1000, 900000)] });
  const moved = (at: string) => ({ ...row(mintA, 'Declining', 900000), previousState: 'Alive', changedAt: at }) as TokenRow;
  const hour = 3600000;
  const asOf = Date.parse(info.asOf!);

  it('leads with the share of value in tokens that changed state within movedHours', () => {
    const found = new Map([
      [mintA, { row: moved(new Date(asOf - m.wallet.movedHours * hour).toISOString()), source: 'snapshot' as const, durability: 'New' as const }],
      [mintC, { row: row(mintC, 'Alive', 900000), source: 'snapshot' as const }],
    ]);
    const holdings = holdingRows(picked, found, 'seed');
    expect(holdings[0].move).toEqual({ from: 'Alive', to: 'Declining', at: new Date(asOf - m.wallet.movedHours * hour).toISOString() });
    expect(holdings[0].durability).toBe('New');
    const result = summarize(picked, holdings, info, info.asOf!, 'seed');
    expect(result.totals.moved).toBe(1);
    expect(result.totals.movedShare).toBeCloseTo(0.75);
    const plain = (text: string) => text.replace(/[\u2060-\u2064]/g, '');
    expect(plain(result.narrative.headline)).toBe(`75% of the checked value is in 1 of 2 tokens that changed state in the last ${m.wallet.movedHours}h.`);
    expect(plain(result.narrative.points[0])).toMatch(/Alive → Declining at .*75% of the checked value/);
  });

  it('ignores a move older than movedHours and any live read', () => {
    const old = new Map([[mintA, { row: moved(new Date(asOf - m.wallet.movedHours * hour - 60000).toISOString()), source: 'snapshot' as const }]]);
    expect(summarize(picked, holdingRows(picked, old, 'seed'), info, info.asOf!, 'seed').totals.moved).toBe(0);
    const live = new Map([[mintA, { row: moved(info.asOf!), source: 'live' as const }]]);
    expect(holdingRows(picked, live, 'seed')[0].move).toBeNull();
  });
});

describe('walletAddress', () => {
  it('accepts an address and explorer links, rejects anything else', () => {
    expect(walletAddress(address)).toBe(address);
    expect(walletAddress(`https://solscan.io/account/${address}?cluster=mainnet`)).toBe(address);
    expect(walletAddress(`https://explorer.solana.com/address/${address}`)).toBe(address);
    expect(walletAddress('hello')).toBeNull();
    expect(walletAddress('0x52908400098527886E0F7030069857D2E4169EE7')).toBeNull();
  });
});

describe('pickHoldings', () => {
  const picked = pickHoldings({
    total_value_usd: '10000', total_holdings: 5,
    balances: [
      balance('11111111111111111111111111111111', 5000, null, 'native'),
      balance(m.walletBase[2], 1000, 9e9),
      balance(mintA, 2500, 50000),
      balance(mintB, 1200, 100),
      balance(mintC, 300, 2000),
    ],
  });
  it('counts base assets, leaves out thin pools and sorts the rest', () => {
    expect(picked.baseUsd).toBe(6000);
    expect(picked.thin).toBe(1);
    expect(picked.thinUsd).toBe(1200);
    expect(picked.toCheck.map((t) => t.mint)).toEqual([mintA, mintC]);
  });

  it('keeps trading evidence from the token read and exposes counts only for complete Golden windows', () => {
    const signals = [{ key: 'repetition', label: 'Trades per wallet', value: m.signals.repetition, threshold: m.signals.repetition, hit: true, evidence: 'Synthetic signal evidence.' }] satisfies TokenRow['signals'];
    const golden = {
      read: 'hold', readAt: info.asOf!, setupAt: info.asOf!, from: info.asOf!, to: info.asOf!,
      trades: 2, complete: true, flow1h: null, flow6h: null, holders: null, holderChange: null,
      entries: [
        { wallet: address, boughtUsd: 100, soldUsd: 0, entryShare: m.golden.entryShare },
        { wallet: mintB, boughtUsd: 100, soldUsd: 100, entryShare: m.golden.entryShare },
      ],
    } satisfies NonNullable<TokenRow['metrics']['golden']>;
    const token = row(mintA, 'Alive', 50000);
    const read = (complete: boolean) => holdingRows(picked, new Map([[mintA, {
      row: { ...token, signals, metrics: { ...token.metrics, golden: { ...golden, complete } } },
      source: 'snapshot' as const,
    }]]), 'seed')[0];

    expect(read(true).signals).toEqual(signals);
    expect(read(true).largeEntries).toEqual({ of: 2, held: 1, read: 'hold', at: info.asOf });
    expect(JSON.stringify(read(true))).not.toContain(address);
    expect(read(false).largeEntries).toBeUndefined();
  });

  it('measures each position against its main pool reserve', () => {
    const found = new Map([[mintA, { row: row(mintA, 'Zombie', 5000), source: 'snapshot' as const }]]);
    const holdings = holdingRows(picked, found, 'seed');
    expect(holdings[0].positionShare).toBeCloseTo(0.5);
    expect(holdings[0].exit).toBe('Low');
    expect(holdings[1].exit).toBe('Unknown');
    expect(holdings[1].source).toBe('none');
    expect(exitLevel(m.exit.high)).toBe('High');
    expect(exitLevel(m.exit.medium)).toBe('Medium');

    const result = summarize(picked, holdings, info, '2026-12-12T20:00:00.000Z', 'seed');
    expect(result.narrative.headline).toContain('Zombie, Declining or Dormant');
    expect(result.narrative.notes.map((n) => n.label)).toContain('Zombie');
    const text = [result.narrative.headline, result.narrative.body, ...result.narrative.points, ...result.narrative.notes.map((n) => n.text), ...holdings.map((h) => h.exitText)];
    for (const line of text) {
      expect(line).not.toMatch(forbidden);
      expect(line).not.toMatch(/\{\{|undefined|NaN/);
    }
    expect(JSON.stringify(result)).not.toContain(address);
  });
});

describe('Wallet grade', () => {
  const picked = pickHoldings({ total_value_usd: '4000', total_holdings: 3, balances: [balance(mintA, 2000, 900000), balance(mintB, 1500, 900000), balance(mintC, 500, 900000)] });
  const flow = (level: 'Inflow' | 'Outflow' | 'Steady', lp: 'removed' | null = null) =>
    ({ level, from: null, hours: 6, reserveBefore: 1, reserveNow: 1, change: level === 'Outflow' ? -0.2 : level === 'Inflow' ? 0.2 : 0, price: null, depth: lp ? -0.08 : null, lp, buyers: null, sellers: null, entries: null, tag: level, text: [] });
  const found = new Map([
    [mintA, { row: row(mintA, 'Alive', 900000), source: 'snapshot' as const, liquidity: flow('Outflow', 'removed') }],
    [mintB, { row: row(mintB, 'Alive', 900000), source: 'snapshot' as const, liquidity: flow('Inflow'), durability: 'Settled' as const }],
    [mintC, { row: row(mintC, 'Golden', 900000), source: 'snapshot' as const, liquidity: flow('Steady') }],
  ]);
  const result = summarize(picked, holdingRows(picked, found, 'seed'), info, info.asOf!, 'seed');
  const by = (mint: string) => result.holdings.find((h) => h.mint === mint)!;

  it('grades Outflow with LP removed as risk and slowing, worst reason first', () => {
    expect(by(mintA)).toMatchObject({ grade: 'risk', trend: 'slowing' });
    expect(by(mintA).flags.map((f) => f.key)).toEqual(['WFLAG_OUTFLOW', 'WFLAG_LP_REMOVED']);
  });
  it('grades an Inflow as watch, never as good', () => {
    expect(by(mintB).grade).toBe('watch');
    expect(by(mintB).flags.find((f) => f.key === 'WFLAG_INFLOW')?.kind).toBe('watch');
  });
  it('grades Golden with a Steady pool as ok and gaining', () => expect(by(mintC)).toMatchObject({ grade: 'ok', trend: 'gaining' }));
  it('groups the shares of the checked value by grade and trend', () => {
    expect(result.grades.find((g) => g.grade === 'risk')).toMatchObject({ count: 1, share: 0.5, mints: [mintA] });
    expect(result.trends.find((t) => t.trend === 'gaining')).toMatchObject({ count: 1, share: 0.125 });
    for (const text of [...result.grades, ...result.trends].map((g) => g.text).filter(Boolean)) expect(text).not.toMatch(forbidden);
    for (const flag of result.holdings.flatMap((h) => h.flags)) expect(flag.text).not.toMatch(forbidden);
  });
});

describe('Liquidity risk to the holdings', () => {
  const picked = pickHoldings({ total_value_usd: '10000', total_holdings: 3, balances: [balance(mintA, 6000, 100000), balance(mintB, 3000, 100000), balance(mintC, 1000, 100000)] });
  const flow = (level: 'Inflow' | 'Outflow' | 'Steady', before: number, now: number, lp: 'removed' | null = null) =>
    ({ level, from: null, hours: 6, reserveBefore: before, reserveNow: now, change: now / before - 1, price: null, depth: lp ? -0.3 : null, lp, buyers: null, sellers: null, entries: null, tag: level, text: [] });
  // A: $6K in a pool that fell $150K → $50K: 4% → 12% of the pool, Exit Medium → Low. B: LP removed. C: Inflow.
  const found = new Map([
    [mintA, { row: row(mintA, 'Alive', 50000), source: 'snapshot' as const, liquidity: flow('Outflow', 150000, 50000) }],
    [mintB, { row: row(mintB, 'Alive', 90000), source: 'snapshot' as const, liquidity: flow('Outflow', 100000, 90000, 'removed') }],
    [mintC, { row: row(mintC, 'Alive', 200000), source: 'snapshot' as const, liquidity: flow('Inflow', 100000, 200000) }],
  ]);
  const { liquidity } = summarize(picked, holdingRows(picked, found, 'seed'), info, info.asOf!, 'seed');

  it('reads every holding with a flow and sets the same position against the reserve then and now', () => {
    expect(liquidity).toMatchObject({ read: 3, of: 3 });
    const a = liquidity.rows.find((r) => r.mint === mintA)!;
    expect(a.positionBefore).toBeCloseTo(6000 / 150000);
    expect(a.positionNow).toBeCloseTo(6000 / 50000);
    expect(a).toMatchObject({ exitBefore: exitLevel(6000 / 150000), exitNow: exitLevel(6000 / 50000) });
    expect(exitLevel(6000 / 150000)).not.toBe(exitLevel(6000 / 50000));
  });
  it('puts LP removed first, then a lost Exit level, then Outflow and Inflow', () => {
    expect(liquidity.rows.map((r) => r.risk)).toEqual(['lp_removed', 'narrowed', 'inflow']);
  });
  it('sums the checked value by flow level, LP removed and lost Exit level', () => {
    expect(liquidity.levels.Outflow).toMatchObject({ count: 2, share: expect.closeTo(0.9), valueUsd: 9000 });
    expect(liquidity.levels.Inflow).toMatchObject({ count: 1, share: expect.closeTo(0.1) });
    expect(liquidity.lpRemoved).toMatchObject({ count: 1, share: expect.closeTo(0.3) });
    expect(liquidity.narrowed).toMatchObject({ count: 1, share: expect.closeTo(0.6) });
  });
  it('writes its lines from templates, with no empty slot and no forbidden wording', () => {
    expect(liquidity.text.length).toBeGreaterThanOrEqual(3);
    for (const text of [...liquidity.text, ...liquidity.rows.map((r) => r.text)]) {
      expect(text).not.toMatch(/\{\{|undefined|NaN/);
      expect(text).not.toMatch(forbidden);
    }
  });
  it('says so when no holding has a reading, instead of borrowing the market map', () => {
    const none = summarize(picked, holdingRows(picked, new Map([[mintA, { row: row(mintA, 'Alive', 50000), source: 'snapshot' as const }]]), 'seed'), info, info.asOf!, 'seed').liquidity;
    expect(none).toMatchObject({ read: 0, rows: [] });
    expect(none.text).toHaveLength(1);
  });
});

it('WALLET-01 keeps unread value in the checked base and native value outside it', () => {
  const picked = pickHoldings({
    total_value_usd: '10000', total_holdings: 3,
    balances: [balance(address, 6000, null, 'native'), balance(mintA, 3000, 50000), balance(mintB, 1000, 50000)],
  });
  const joined = new Map([[mintA, { row: row(mintA, 'Zombie', 50000), source: 'snapshot' as const }]]);
  const result = summarize(picked, holdingRows(picked, joined, 'test'), info, info.asOf!, 'test');
  expect(result.totals.checkedUsd).toBe(4000);
  expect(result.grades.find(({ grade }) => grade === 'risk')).toMatchObject({ count: 1, share: 0.75 });
  expect(result.grades.find(({ grade }) => grade === 'unread')).toMatchObject({ count: 1, share: 0.25 });
});
