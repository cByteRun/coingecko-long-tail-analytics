import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import { plain } from '../shared/marks.ts';
import type { FlowRow, LiquidityFlow, Metrics, TokenRow, TopTraders } from '../shared/types.ts';
import { check } from '../server/copy/render.ts';
import { heatBacked, heatSignals, hotRows } from '../server/lifecycle/heat.ts';
import { backingVerdict, liquidityAnswer } from '../server/lifecycle/backing.ts';

/** Hot by liquidity and the Liquidity answer card fire at their parameters. All metrics here are synthetic. */

const flow = (patch: Partial<LiquidityFlow> = {}): LiquidityFlow => ({
  level: 'Inflow', from: null, hours: 6, reserveBefore: 40000, reserveNow: 50000, change: 0.25, price: null, depth: null, lp: null,
  buyers: null, sellers: null, entries: null, tag: 'Inflow', text: [], ...patch,
});
const metrics = (patch: Partial<Metrics> = {}): Metrics => ({
  priceUsd: 1, pricePath: [], priceChange24h: 80, marketCapUsd: 1e6, fdvUsd: 1e6, reserveUsd: 50000,
  volume: { m5: 0, h1: 20000, h6: 0, h24: 400000 }, trades: { h1: 0, h6: 0, h24: 1000 }, buys24h: 0, sells24h: 0,
  wallets: { h1: 0, h6: 0, h24: 1500 }, buyers24h: 900, sellers24h: 600, ...patch,
});
const row = (patch: Partial<TokenRow> = {}, m2: Partial<Metrics> = {}, f: Partial<LiquidityFlow> = {}) =>
  ({ mint: 'M', pool: 'P', symbol: 'TEST', name: 'Test', image: null, dex: 'pumpswap', launchpad: 'Pump.fun', state: 'Alive', score: 0,
    trendingRank: 1, metrics: metrics(m2), liquidity: flow(f), ...patch }) as TokenRow;
const toFlow = (r: TokenRow) => ({ mint: r.mint, symbol: r.symbol, state: r.state, flow: r.liquidity! }) as FlowRow;

describe('Hot by liquidity', () => {
  it('counts the five heat signals at their cutoffs', () => {
    const hits = heatSignals(row()).filter((s) => s.hit).map((s) => s.key);
    expect(hits).toEqual(['price', 'pace', 'buyers', 'wallets', 'inflow']);
    const none = heatSignals(row({}, { priceChange24h: m.heat.price * 100 - 1, volume: { m5: 0, h1: 1000, h6: 0, h24: 400000 }, buyers24h: 600, sellers24h: 600, wallets: { h1: 0, h6: 0, h24: m.heat.wallets - 1 } }, { level: 'Steady', change: 0.05 }));
    expect(none.filter((s) => s.hit)).toEqual([]);
  });

  it('reads only backed pools: no Outflow, no LP removal, reserve at least heat.minReserve', () => {
    expect(heatBacked(row())).toBe(true);
    expect(heatBacked(row({}, {}, { level: 'Outflow', change: -0.2 }))).toBe(false);
    expect(heatBacked(row({}, {}, { level: 'Steady', lp: 'removed' }))).toBe(false);
    expect(heatBacked(row({}, { reserveUsd: m.heat.minReserve - 1 }))).toBe(false);
    expect(heatBacked(row({ state: 'Unknown' }))).toBe(false);
  });

  it('ranks by signal count, then relative flow, then 24h volume', () => {
    const rank = hotRows([
      row({ mint: 'smaller-volume' }, {}, { change: 0.3 }),
      row({ mint: 'fewer-signals' }, { priceChange24h: 0 }, { change: 0.9 }),
      row({ mint: 'smaller-flow' }, {}, { change: 0.2 }),
      row({ mint: 'larger-volume' }, { volume: { m5: 0, h1: 50000, h6: 0, h24: 500000 } }, { change: 0.3 }),
    ], toFlow, 's');
    expect(rank.rows.map(({ mint }) => mint)).toEqual(['larger-volume', 'smaller-volume', 'smaller-flow', 'fewer-signals']);
  });

  it('keeps a Zombie token hot and says the heat is not the state, in clean text', () => {
    const out = hotRows([row({ state: 'Zombie', score: 3 })], toFlow, 'seed');
    expect(out.count).toBe(1);
    expect(plain(out.rows[0].text[1])).toMatch(/not the state/);
    for (const line of [...out.text, ...out.rows[0].text]) expect(check(plain(line), []).filter((p) => p !== 'number not traced to a slot')).toEqual([]);
  });
});

describe('Liquidity answer card', () => {
  const traders: TopTraders = { window: null, rows: [], holdersRead: false, text: [], kinds: [] } as unknown as TopTraders;
  const input = (f: Partial<LiquidityFlow> = {}, m2: Partial<Metrics> = {}, removedEvent = false) =>
    ({ ticker: 'TEST', flow: flow(f), metrics: metrics(m2), removedEvent, probe: 'High' as const, traders, seed: 's' });

  it('takes the first rule that applies', () => {
    expect(backingVerdict(input({ lp: 'removed' })).verdict).toBe('LP removed');
    expect(backingVerdict(input({}, {}, true)).verdict).toBe('LP removed');
    expect(backingVerdict(input({ level: 'Outflow', change: -0.3 })).verdict).toBe('Draining');
    expect(backingVerdict(input({}, { volume: { m5: 0, h1: 0, h6: 0, h24: 50000 * m.signals.turnover } })).verdict).toBe('Thin for its volume');
    expect(backingVerdict(input({ level: 'Unknown', change: null })).verdict).toBe('Not read');
    expect(backingVerdict(input()).verdict).toBe('Filling');
    expect(backingVerdict(input({ level: 'Steady', change: 0.02 })).verdict).toBe('Steady');
    expect(backingVerdict(input({ price: 0.24, depth: 0.01 })).verdict).toBe('Price-led');
    expect(backingVerdict(input({ price: 0.1, depth: 0.12 })).verdict).toBe('Filling');
  });

  it('tests turnover in multiples of reserve with an inclusive cutoff', () => {
    for (const reserveUsd of [50000, 100000]) {
      const at = reserveUsd * m.signals.turnover;
      const withVolume = (h24: number) => input({}, { reserveUsd, volume: { m5: 0, h1: 0, h6: 0, h24 } });
      expect(backingVerdict(withVolume(at - 1)).verdict).toBe('Filling');
      expect(backingVerdict(withVolume(at)).verdict).toBe('Thin for its volume');
    }
  });

  it('uses the absolute depth cutoff to distinguish price-led inflow from filling', () => {
    for (const depth of [0, m.liquidityFlow.lpMove - 0.001, -m.liquidityFlow.lpMove + 0.001]) {
      expect(backingVerdict(input({ price: 0.2, depth })).verdict).toBe('Price-led');
    }
    expect(backingVerdict(input({ price: 0.2, depth: m.liquidityFlow.lpMove })).verdict).toBe('Filling');
    expect(backingVerdict(input({ price: null, depth: 0 })).verdict).toBe('Filling');
  });

  it('LIQ-04 lets a returned removal event override Inflow and high turnover', () => {
    const answer = liquidityAnswer(input({ level: 'Inflow', change: 0.5, lp: 'added' }, {
      volume: { m5: null, h1: null, h6: null, h24: 50000 * (m.signals.turnover + 1) },
    }, true));
    expect(answer).toMatchObject({
      verdict: 'LP removed', code: 'BACK_LP_REMOVED',
      figures: { change: 0.5, lp: 'added', turnover: m.signals.turnover + 1, top: { netUsd: null, share: null } },
    });
  });

  it('writes clean text with the window and the estimate-by-reserve notice', () => {
    const answer = liquidityAnswer(input());
    expect(plain(answer.text)).toMatch(/6h/);
    expect(plain(answer.position!)).toMatch(/estimate by reserve/);
    for (const line of [answer.text, answer.wallets!, answer.position!]) expect(check(plain(line), []).filter((p) => p !== 'number not traced to a slot')).toEqual([]);
  });
});

it('LIQ-03 counts a backed pool with unread signals in coverage, but not as hot', () => {
  const backed = row({}, {
    priceChange24h: null, volume: { m5: null, h1: null, h6: null, h24: null },
    buyers24h: null, sellers24h: null, wallets: { h1: null, h6: null, h24: null },
  }, { level: 'Steady', change: 0 });
  const unbacked = row({ mint: 'UNBACKED' }, {}, { level: 'Unknown', change: null });
  expect(hotRows([backed, unbacked], toFlow, 'test')).toMatchObject({ read: 1, count: 0, rows: [] });
});
