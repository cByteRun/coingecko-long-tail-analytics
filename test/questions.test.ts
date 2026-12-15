import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import { plain } from '../shared/marks.ts';
import { evidenceSource } from '../shared/sources.ts';
import type { Candle, LiquidityEvent, Metrics, StateDurability, StructureRead } from '../shared/types.ts';
import { forbidden } from '../server/copy/render.ts';
import { poolActivity, type PoolInput } from '../server/lifecycle/pools.ts';
import { liquidityEventsRead, moveQuestions, type QuestionInput, type Reading } from '../server/lifecycle/questions.ts';

// A signature-shaped (64-byte base58) illustrative value: a link is built only for a valid signature.
const txRemove = '5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW';

/**
 * Regression guards for what Token Autopsy tells a reader about a move: which source each piece of evidence carries,
 * and what the four questions to the move may and may not claim. All inputs are synthetic and illustrative.
 */

const hour = 3600000;
const now = Date.parse('2026-12-14T12:00:00Z');
const iso = (t: number) => new Date(t).toISOString();
const moveAt = iso(now - 8 * hour);

const metrics = (patch: Partial<Metrics> = {}, wallets6h = 100, trades6h = 300, reserve = 50000): Metrics => ({
  priceUsd: 0.01, pricePath: [], priceChange24h: 0, marketCapUsd: 1e6, fdvUsd: 1e6, reserveUsd: reserve,
  volume: { m5: 10, h1: 1000, h6: 6000, h24: 24000 }, trades: { h1: 50, h6: trades6h, h24: 1200 },
  buys24h: 600, sells24h: 600, wallets: { h1: 20, h6: wallets6h, h24: 300 }, buyers24h: 150, sellers24h: 150, ...patch,
});

/** Readings every 15 minutes over the last 20h; trader counts and reserve change at `moveAt`. */
function readings({ before = { w: 100, n: 300, r: 50000 }, after = { w: 100, n: 300, r: 50000 }, step = 15 * 60000 } = {}): Reading[] {
  const rows: Reading[] = [];
  for (let t = now - 20 * hour; t <= now; t += step) {
    // The reading at the move counts the window that ends at it, so it carries the earlier values.
    const side = t > Date.parse(moveAt) ? after : before;
    rows.push({ at: iso(t), metrics: metrics({}, side.w, side.n, side.r) });
  }
  return rows;
}

const candles = (fromHours: number, toHours: number, beforeV: number, afterV: number): Candle[] => {
  const list: Candle[] = [];
  for (let t = Math.floor((now - fromHours * hour) / hour) * hour; t < now - toHours * hour; t += hour) {
    list.push({ t, o: 1, h: 1, l: 1, c: 1, v: t < Date.parse(moveAt) ? beforeV : afterV });
  }
  return list;
};

function pools(main: [number, number], other: [number, number] | null) {
  const inputs: PoolInput[] = [{ pool: 'MainPool1111111111111111111111111111111111', dex: 'Raydium', main: true, reserveUsd: 50000, candles: candles(24, 0, ...main) }];
  if (other) inputs.push({ pool: 'OtherPool222222222222222222222222222222222', dex: 'Meteora', main: false, reserveUsd: 30000, candles: candles(24, 0, ...other) });
  return poolActivity({ pools: inputs, moveAt, now, seed: 's' });
}

const durability: StateDurability = {
  level: 'New', state: 'Declining', since: moveAt, snapshots: 2, hours: 8, taken: 2, recentMoves: 1,
  move: { from: 'Alive', to: 'Declining', at: moveAt, check: 'held', next: { at: iso(Date.parse(moveAt) + 15 * 60000), state: 'Declining', hours: 0.3 }, later: null },
  base: null, text: [], outcome: ['The next snapshot still read Declining.'],
};
const sample = (before: number, after: number): StructureRead['sample'] => ({
  coverage: 'thin', sides: { before, after }, moveAt, windows: [], comparable: before >= m.structure.compareMinTrades && after >= m.structure.compareMinTrades,
});

const input = (patch: Partial<QuestionInput> = {}): QuestionInput => ({
  moveAt, readings: readings(), pools: pools([1000, 1000], [500, 500]), sample: sample(150, 150),
  liquidity: { events: [], read: true }, durability, revisit: { text: ['The next snapshot is due about 2026-12-14 12:15 UTC.'] },
  state: 'Declining', seed: 's', ...patch,
});
const row = (result: ReturnType<typeof moveQuestions>, key: string) => result!.rows.find((item) => item.key === key)!;
const text = (lines: string[]) => plain(lines.join(' '));

describe('Evidence source labels', () => {
  const base = { snapshotAt: '2026-12-13T20:00:00.000Z', readAt: '2026-12-13T20:20:00.000Z' };

  it('labels trades and pool volume kept with a move as kept, with the time of that read', () => {
    const kept = { ...base, archived: true, kept: true };
    expect(evidenceSource(kept, 'trades')).toEqual({ kind: 'kept', at: base.readAt });
    expect(evidenceSource(kept, 'pools')).toEqual({ kind: 'kept', at: base.readAt });
  });

  it('labels the Exit Capacity reserve and the state as stored at the snapshot, never as a kept or live read', () => {
    for (const view of [{ archived: true, kept: true }, { archived: true, kept: false }, { archived: false, kept: false }]) {
      expect(evidenceSource({ ...base, ...view }, 'reserve')).toEqual({ kind: 'snapshot', at: base.snapshotAt });
      expect(evidenceSource({ ...base, ...view }, 'state')).toEqual({ kind: 'snapshot', at: base.snapshotAt });
    }
  });

  it('never ties holders to the trades kept with a move', () => {
    expect(evidenceSource({ ...base, archived: true, kept: true }, 'holders')).toBeNull();
    expect(evidenceSource({ ...base, archived: false, kept: false }, 'holders')).toEqual({ kind: 'live', at: base.readAt });
  });

  it('shows no CoinGecko read on a stored snapshot that kept none', () => {
    const view = { ...base, readAt: null, archived: true, kept: false };
    expect(evidenceSource(view, 'trades')).toBeNull();
    expect(evidenceSource(view, 'pools')).toBeNull();
  });

  it('labels the rule reason with the snapshot of the move it was recorded at, not the snapshot viewed', () => {
    // MIHAO: Declining → Alive recorded at 16:25, page opened on the 02:05 snapshot.
    const moveAt = '2026-12-13T16:25:05.835Z';
    for (const view of [{ archived: true, kept: false }, { archived: false, kept: false }]) {
      expect(evidenceSource({ ...base, ...view }, 'rule', moveAt)).toEqual({ kind: 'snapshot', at: moveAt });
    }
    expect(evidenceSource({ ...base, archived: false, kept: false }, 'rule', null)).toEqual({ kind: 'snapshot', at: base.snapshotAt });
  });

  it('labels liquidity events by where they came from', () => {
    expect(evidenceSource({ ...base, archived: false, kept: false, liquidity: 'coingecko' }, 'liquidity')?.kind).toBe('live');
    expect(evidenceSource({ ...base, archived: false, kept: false, liquidity: 'snapshots' }, 'liquidity')?.kind).toBe('snapshot');
    expect(evidenceSource({ ...base, archived: true, kept: true, liquidity: 'coingecko' }, 'liquidity')?.kind).toBe('snapshot');
  });
});

describe('Questions to the move', () => {
  it('asks nothing without a move', () => {
    expect(moveQuestions(input({ moveAt: null }))).toBeNull();
  });

  it('answers all four questions in order, each with a source and an anchor', () => {
    const result = moveQuestions(input())!;
    expect(result.rows.map((item) => item.key)).toEqual(['activity', 'participants', 'reserve', 'next']);
    for (const item of result.rows) {
      expect(item.answer).toBeTruthy();
      expect(item.anchor).toBeTruthy();
      expect(item.text.length).toBeGreaterThan(0);
      expect(text(item.text)).not.toMatch(forbidden);
      expect(text(item.text)).not.toMatch(/undefined|NaN|null/);
    }
  });

  describe('reserve', () => {
    const fell = { readings: readings({ after: { w: 100, n: 300, r: 20000 } }) };
    const removal = (at: number, source: LiquidityEvent['source'] = 'coingecko'): LiquidityEvent =>
      ({ at: iso(at), kind: 'remove', usd: -30000, after: null, source, tx: source === 'coingecko' ? txRemove : null });

    it('names a withdrawal only with a CoinGecko removal event, and links it', () => {
      const result = moveQuestions(input({ ...fell, liquidity: { events: [removal(Date.parse(moveAt) - 10 * 60000)], read: true } }));
      const item = row(result, 'reserve');
      expect(item.code).toBe('ASK_RES_REMOVED');
      expect(item.links[0].url).toBe(`https://solscan.io/tx/${txRemove}`);
      expect(result!.lead?.key).toBe('reserve');
    });

    it('calls a drop between snapshots a fall of the reserve, not a removal', () => {
      // A reserve change between snapshots is stored as a 'remove' kind with source 'snapshots': it is not a CoinGecko event.
      const result = moveQuestions(input({ ...fell, liquidity: { events: [removal(Date.parse(moveAt), 'snapshots')], read: false } }));
      const item = row(result, 'reserve');
      expect(item.code).toBe('ASK_RES_FELL_UNREAD');
      expect(item.links).toEqual([]);
      expect(text(item.text)).toContain('no withdrawal is named');
      expect(item.answer).not.toMatch(/with a liquidity removal/);
    });

    it('says no removal was returned only when the events cover the span', () => {
      expect(row(moveQuestions(input({ ...fell, liquidity: { events: [], read: true } })), 'reserve').code).toBe('ASK_RES_FELL');
      // The full page of latest events all falls after the reading before the move: older removals may be missing.
      const recent = Array.from({ length: liquidityEventsRead }, (_, index): LiquidityEvent =>
        ({ at: iso(now - index * 60000), kind: 'add', usd: 10, after: null, source: 'coingecko', tx: `TxAdd${index}` }));
      expect(row(moveQuestions(input({ ...fell, liquidity: { events: recent, read: true } })), 'reserve').code).toBe('ASK_RES_FELL_UNREAD');
    });

    it('does not answer "held" when the reserve rule read a fall from its 24h high before the move', () => {
      // As ORDILINK on 2026-12-14 00:29: 24h high $74.4K, $52.9K at the reading before the move, $49.6K at it.
      const list = readings({ before: { w: 100, n: 300, r: 52900 }, after: { w: 100, n: 300, r: 49600 } })
        .map((reading, index) => (index === 4 ? { ...reading, metrics: { ...reading.metrics, reserveUsd: 74400 } } : reading));
      const item = row(moveQuestions(input({ readings: list })), 'reserve');
      expect(item.code).toBe('ASK_RES_FELL_EARLIER');
      expect(text(item.text)).toContain('high of $74.4K');
      // Each change is printed against its own base: −6.2% from the reading before the move, −33% from the high.
      expect(text(item.text)).toContain('to $49.6K at');
      expect(text(item.text)).toMatch(/\(−6\.2%\)/);
      expect(text(item.text)).toContain('the reserve is −33%');
      expect(item.answer).not.toMatch(/held/i);
    });

    it('holds a small change as no reserve change', () => {
      const item = row(moveQuestions(input({ readings: readings({ after: { w: 100, n: 300, r: 48000 } }) })), 'reserve');
      expect(item.code).toBe('ASK_RES_HELD');
    });

    it('warns when the readings name different main pools', () => {
      const item = row(moveQuestions(input({ ...fell, pool: { before: 'A', at: 'B', now: 'B', changed: true } })), 'reserve');
      expect(text(item.text)).toContain('different main pools');
    });
  });

  describe('participants', () => {
    it('tells fewer traders from the same traders trading less', () => {
      const fewer = row(moveQuestions(input({ readings: readings({ after: { w: 50, n: 150, r: 50000 } }) })), 'participants');
      expect(fewer.code).toBe('ASK_PART_FEWER');
      const quieter = row(moveQuestions(input({ readings: readings({ after: { w: 100, n: 120, r: 50000 } }) })), 'participants');
      expect(quieter.code).toBe('ASK_PART_QUIETER');
      const both = row(moveQuestions(input({ readings: readings({ after: { w: 50, n: 60, r: 50000 } }) })), 'participants');
      expect(both.code).toBe('ASK_PART_BOTH');
    });

    it('compares two windows that do not overlap', () => {
      const item = row(moveQuestions(input({ readings: readings({ after: { w: 50, n: 150, r: 50000 } }) })), 'participants');
      const times = [...text(item.text).matchAll(/(\d{4}-\d{2}-\d{2} \d{2}:\d{2}) UTC/g)].map((match) => Date.parse(`${match[1].replace(' ', 'T')}:00Z`));
      expect(times).toHaveLength(2);
      expect(Math.abs(times[0] - times[1])).toBeGreaterThanOrEqual(m.questions.windowHours * hour - m.questions.toleranceMinutes * 60000);
    });

    it('does not compare when no two readings are a window apart', () => {
      const close = readings().filter((reading) => Date.parse(reading.at) >= Date.parse(moveAt) - 30 * 60000 && Date.parse(reading.at) <= Date.parse(moveAt) + 30 * 60000);
      const item = row(moveQuestions(input({ readings: close })), 'participants');
      expect(item.code).toBe('COV_ASK_PART_MISSING');
      expect(item.kind).toBe('caveat');
    });

    it('never claims a count held still when it moved just under the cutoff', () => {
      // Traders −24.7% prints as −25% yet is under `structure.changeMin`; the text must not call it about the same.
      const item = row(moveQuestions(input({ readings: readings({ before: { w: 4579, n: 24269, r: 50000 }, after: { w: 3447, n: 11720, r: 50000 } }) })), 'participants');
      expect(item.code).toBe('ASK_PART_QUIETER');
      expect(text(item.text)).toContain('−25%');
      expect(text([item.answer, ...item.text])).not.toMatch(/about as many|same number|unchanged|held still/i);
    });

    it('prints both sample sides and does not compare wallets inside a thin sample', () => {
      // As in a real case read on 2026-12-14: 297 trades before the move and 3 after it.
      const item = row(moveQuestions(input({ sample: sample(297, 3) })), 'participants');
      expect(text(item.text)).toContain('297 trades before the move and 3 after it');
      expect(text(item.text)).toContain('the wallets inside it are not compared');
    });
  });

  describe('activity', () => {
    it('tells a move between pools from a fade, and lists the pools compared', () => {
      const out = row(moveQuestions(input({ pools: pools([1000, 200], [200, 1000]) })), 'activity');
      expect(out.code).toBe('ASK_ACT_OUT');
      expect(text(out.text)).toContain('Compared: Raydium Main…1111, Meteora Othe…2222.');
      const faded = row(moveQuestions(input({ pools: pools([1000, 200], [500, 100]) })), 'activity');
      expect(faded.code).toBe('ASK_ACT_FADED');
    });

    it('cannot call a single pool a move between pools', () => {
      const item = row(moveQuestions(input({ pools: pools([1000, 200], null) })), 'activity');
      expect(item.code).toBe('ASK_ACT_SINGLE');
    });

    it('is a caveat on a stored snapshot whose pools were not read', () => {
      const archived = poolActivity({ pools: [], moveAt, now, seed: 's', archived: true });
      const item = row(moveQuestions(input({ pools: archived })), 'activity');
      expect(item.kind).toBe('caveat');
      expect(item.code).toBe('COV_ASK_ACT_ARCHIVED');
    });
  });

  it('does not call a move pending on a stored snapshot whose next observation exists', () => {
    const pending = { ...durability, move: { ...durability.move!, check: 'pending' as const, next: null } };
    expect(row(moveQuestions(input({ durability: pending, archived: true })), 'next').code).toBe('ASK_NEXT_LATER');
    expect(row(moveQuestions(input({ durability: pending })), 'next').code).toBe('ASK_NEXT_PENDING');
  });

  it('leads with a liquidity removal over a pool shift and a pool shift over a change in traders', () => {
    const shift = { pools: pools([1000, 200], [200, 1000]), readings: readings({ after: { w: 50, n: 150, r: 50000 } }) };
    expect(moveQuestions(input(shift))!.lead?.key).toBe('activity');
    expect(moveQuestions(input({ readings: shift.readings }))!.lead?.key).toBe('participants');
    expect(moveQuestions(input())!.lead).toBeNull();
  });
});

it('TRADE-04 withholds a participant change when the later six-hour wallet denominator is zero', () => {
  const history = readings({ after: { w: 0, n: 100, r: 50000 } });
  expect(row(moveQuestions(input({ readings: history })), 'participants')).toMatchObject({
    code: 'COV_ASK_PART_MISSING', kind: 'caveat', anchor: 'trading-structure',
  });
});
