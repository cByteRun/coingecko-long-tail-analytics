import { describe, expect, it } from 'vitest';
import { methodology as m, states } from '../shared/methodology.ts';
import { plain } from '../shared/marks.ts';
import type { GoldenEvidence, Metrics, State, StateCode, TokenRow } from '../shared/types.ts';
import { rates } from '../server/copy/narratives.ts';
import { tokenLens, watchable } from '../server/copy/watch.ts';
import { poolAge } from '../server/detectors/zombie.ts';
import { probeExit } from '../server/exit.ts';
import { classify } from '../server/lifecycle/classify.ts';
import { readCases } from '../scripts/cases.ts';
import { oracleGrade, oracleProbe, oracleState, rowProblems, textProblems } from '../scripts/invariants.ts';

/**
 * Business invariants: every state, grade, reference position and reason a screen shows follows the written
 * Methodology, including at the exact cutoffs. The oracle in scripts/invariants.ts restates the Methodology tables
 * independently of the classifier; `pnpm validate:snapshot` runs the same checks on a stored snapshot.
 * All metrics here are synthetic, except the frozen real cases.
 */

const now = Date.parse('2026-12-13T12:00:00Z');
const asOf = new Date(now);
const created = (hours: number) => new Date(now - hours * 3600000).toISOString();

const base = (patch: Partial<Metrics> = {}): Metrics => ({
  priceUsd: 0.01, pricePath: [], priceChange24h: 4, marketCapUsd: 1e6, fdvUsd: 1e6, reserveUsd: 50000,
  volume: { m5: 100, h1: 2000, h6: 12000, h24: 48000 }, trades: { h1: 40, h6: 240, h24: 960 },
  buys24h: 500, sells24h: 460, wallets: { h1: 30, h6: 150, h24: 400 }, buyers24h: 260, sellers24h: 220,
  ...patch,
});

function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Observations that sit on the cutoffs: each one sets one ratio exactly at its parameter, one step below or one step
 * above, on top of random background values. Boundaries are where a wrong comparison (> instead of ≥) shows.
 */
function boundarySamples(count: number, seed: number) {
  const next = random(seed);
  const pick = <T,>(items: readonly T[]) => items[Math.floor(next() * items.length)];
  const nudge = () => pick([-1, 0, 0, 1]);
  return Array.from({ length: count }, (_, index) => {
    const wallets24 = 20 + Math.floor(next() * 4000);
    const reserve = pick([m.minLifecycleReserve + nudge(), 5000, 20000, m.positionProbeUsd / m.exit.high + nudge(), m.positionProbeUsd / m.exit.medium + nudge(), 400000]);
    const volume24 = Math.round(reserve * pick([0.5, 3, m.signals.turnover, 25]));
    let metrics = base({
      reserveUsd: reserve,
      volume: { m5: 0, h1: 0, h6: Math.round(volume24 * next()), h24: volume24 },
      trades: { h1: 0, h6: 0, h24: Math.max(1, Math.round(wallets24 * (1 + next() * 8))) },
      wallets: { h1: 0, h6: Math.round(wallets24 * next()), h24: wallets24 },
      buyers24h: Math.round(wallets24 * next()), sellers24h: Math.round(wallets24 * next()),
    });
    switch (index % 9) {
      case 0: metrics = { ...metrics, trades: { ...metrics.trades, h24: wallets24 * m.signals.repetition + nudge() } }; break;
      case 1: { const both = Math.round(wallets24 * m.signals.cycling) + nudge(); metrics = { ...metrics, buyers24h: wallets24, sellers24h: both }; break; }
      case 2: metrics = { ...metrics, volume: { ...metrics.volume, h24: reserve * m.signals.turnover + nudge() } }; break;
      case 3: metrics = { ...metrics, wallets: { ...metrics.wallets, h6: Math.round(wallets24 * m.signals.noExpansion) + nudge() }, volume: { ...metrics.volume, h6: Math.round(volume24 * m.expansionVolume) + nudge() } }; break;
      case 4: metrics = { ...metrics, trades: { ...metrics.trades, h24: m.minTrades24h + nudge() } }; break;
      case 5: metrics = { ...metrics, volume: { ...metrics.volume, h6: Math.round(volume24 / 4 * m.declineRate) + nudge() } }; break;
      case 6: metrics = { ...metrics, volume: { ...metrics.volume, h6: Math.round(volume24 / 4 * m.declineHoldRate) + nudge() } }; break;
      // 6h rate at revivalRate × the earlier 18h: h6 / 6 = 2 × (h24 − h6) / 18, so h6 = h24 × 2 / 5 for revivalRate 2.
      case 7: metrics = { ...metrics, volume: { ...metrics.volume, h6: Math.round(volume24 * m.revivalRate / (3 + m.revivalRate)) + nudge() }, wallets: { ...metrics.wallets, h6: Math.round(wallets24 * m.revivalWallets) + nudge() } }; break;
      // Return from silence: all 24h volume falls in the last 6h.
      case 8: metrics = { ...metrics, volume: { ...metrics.volume, h6: volume24 }, wallets: { ...metrics.wallets, h6: wallets24 } }; break;
    }
    // Golden evidence on a third of the samples, each figure at its cutoff, a step either side or clear of it.
    if (next() < 0.35) {
      const read = pick(['setup', 'hold'] as const);
      const edge = (1 + m.golden.flowEdge) * 1000 + nudge();
      const golden: GoldenEvidence = {
        read, readAt: pick([asOf.toISOString(), new Date(now - 30 * 60000).toISOString()]), from: created(6), to: asOf.toISOString(), trades: 300,
        complete: next() < 0.85, setupAt: asOf.toISOString(),
        flow1h: { buyUsd: edge, sellUsd: 1000, wallets: 50, twoWay: 5 },
        flow6h: { buyUsd: pick([edge, 3000]), sellUsd: 1000, wallets: 100, twoWay: pick([m.golden.maxTwoWay * 100 - 1, m.golden.maxTwoWay * 100, 10]) },
        entries: [{ wallet: 'A', boughtUsd: 1000, soldUsd: pick([0, (1 - m.golden.holdConviction) * 1000, (1 - m.golden.holdConviction) * 1000 + 1]), entryShare: 0.02 },
          { wallet: 'B', boughtUsd: 1000, soldUsd: 0, entryShare: 0.02 }],
        holders: 1000, holderChange: pick([m.golden.holderGrowth, m.golden.holderGrowth - 0.001, 0.1, null]),
        ...(read === 'hold' ? { reserveChange: pick([-m.golden.reserveDrop, -m.golden.reserveDrop - 0.001, 0, null]) } : {}),
      };
      metrics = { ...metrics, reserveUsd: pick([reserve, m.golden.minReserve, m.golden.minReserve - 1, 400000]), golden };
    }
    const previousState = pick(states) as State;
    // The previous reserve sits at the reserveDrop cutoff, one step either side or on it.
    const previousReserve = reserve / (1 - m.reserveDrop) + nudge();
    const previousGolden = metrics.golden && next() < 0.7 ? { golden: { ...metrics.golden, read: 'setup' as const } } : {};
    const previous = next() < 0.25 ? null : {
      state: previousState,
      code: (metrics.golden && next() < 0.5 ? 'STATE_ALIVE_GOLDEN_SETUP' : null) as StateCode | null,
      reserveUsd: previousReserve as number | null,
      metrics: next() < 0.5 ? base({ reserveUsd: previousReserve, volume: { m5: 0, h1: 0, h6: next() < 0.5 ? 1000 : 4000, h24: 16000 }, ...previousGolden }) : null,
    };
    const age = pick([null, m.declineAgeHours + nudge(), m.revivalAgeHours + nudge(), m.expansionAgeHours - 0.5, 200]);
    return { metrics, previous, poolCreatedAt: age == null ? null : created(age) };
  });
}

describe('classifier and Methodology oracle agree', () => {
  const samples = boundarySamples(6000, 20261213);

  it('on observations at, below and above every cutoff', () => {
    const seen = new Set<string>();
    for (const { metrics, previous, poolCreatedAt } of samples) {
      const result = classify(metrics, previous, poolCreatedAt, now);
      const expected = oracleState({ metrics, previous: previous ? { state: previous.state, code: previous.code, metrics: previous.metrics ?? { ...base(), reserveUsd: previous.reserveUsd } } : null, ageHours: poolAge(poolCreatedAt, now), now });
      // The oracle reads the previous reserve from the previous metrics; give both the same reading.
      const again = classify(metrics, previous ? { ...previous, metrics: previous.metrics ?? { ...base(), reserveUsd: previous.reserveUsd } } : null, poolCreatedAt, now);
      expect(again.code, JSON.stringify({ metrics, previous, poolCreatedAt })).toBe(expected.code);
      seen.add(result.code);
    }
    // The generator reaches every rule that needs trades and a reserve, so agreement covers each branch after the data floors.
    expect([...seen].sort()).toEqual(['STATE_ALIVE', 'STATE_ALIVE_GOLDEN_LOST', 'STATE_ALIVE_GOLDEN_SETUP', 'STATE_DECLINING_HOLD', 'STATE_DECLINING_RESERVE', 'STATE_DECLINING_VOLUME', 'STATE_GOLDEN', 'STATE_REVIVING',
      'STATE_UNKNOWN_FEW_TRADES', 'STATE_UNKNOWN_THIN_RESERVE', 'STATE_ZOMBIE']);
  });

  it('on every frozen real case', () => {
    for (const c of readCases()) {
      const expected = oracleState({
        metrics: c.metrics,
        previous: c.previous ? { state: c.previous.state, code: c.previous.code, reserveHigh: c.previous.reserveHigh, metrics: c.previous.metrics ?? { ...base(), reserveUsd: c.previous.reserveUsd } } : null,
        ageHours: poolAge(c.token.poolCreatedAt, Date.parse(c.snapshot.asOf)),
      });
      expect(expected.state, c.id).toBe(c.expected.state);
    }
  });
});

describe('Reviving after silence', () => {
  const quiet = base({ volume: { m5: 0, h1: 400, h6: 2400, h24: 2400 }, trades: { h1: 4, h6: 30, h24: 30 }, wallets: { h1: 5, h6: 20, h24: 20 }, buyers24h: 12, sellers24h: 9 });
  const dormant = base({ volume: { m5: 0, h1: 0, h6: 0, h24: 0 }, trades: { h1: 0, h6: 0, h24: 0 }, wallets: { h1: 0, h6: 0, h24: 0 } });

  it('a Dormant pool that trades again, with no volume in the earlier 18h, is Reviving', () => {
    const result = classify(quiet, { state: 'Dormant', reserveUsd: quiet.reserveUsd, metrics: dormant }, created(72), now, 'quiet');
    expect(result.state).toBe('Reviving');
    expect(rates(quiet).rateRatio).toBeNull();
  });

  it('the reason names the 6h volume and the silent 18h, never a ratio it cannot compute', () => {
    for (let index = 0; index < 40; index += 1) {
      const why = plain(classify(quiet, { state: 'Dormant', reserveUsd: quiet.reserveUsd, metrics: dormant }, created(72), now, `seed${index}`).why);
      expect(why).toContain('$2.4K');
      expect(why).toMatch(/no volume in the earlier 18h|without volume/);
      expect(why).not.toMatch(/×/);
    }
  });

  it('a Reviving reason with earlier volume gives the ratio and never claims silence', () => {
    const rising = base({ volume: { m5: 0, h1: 2000, h6: 12000, h24: 30000 }, wallets: { h1: 30, h6: 200, h24: 400 } });
    for (let index = 0; index < 40; index += 1) {
      const result = classify(rising, { state: 'Declining', reserveUsd: rising.reserveUsd, metrics: rising }, created(72), now, `seed${index}`);
      expect(result.state).toBe('Reviving');
      expect(plain(result.why)).toMatch(/×/);
      expect(plain(result.why)).not.toMatch(/no volume|without volume/);
    }
  });

  it('a launch is not a revival: the same silence on a pool younger than revivalAgeHours stays Alive', () => {
    expect(classify(quiet, null, created(m.revivalAgeHours - 1), now).state).toBe('Alive');
  });
});

describe('reasons name the value that decided them', () => {
  it('a Declining pool with no 6h volume says so instead of printing −100%', () => {
    const silent = base({ volume: { m5: 0, h1: 0, h6: 0, h24: 900 }, trades: { h1: 0, h6: 0, h24: 14 }, wallets: { h1: 0, h6: 0, h24: 9 } });
    for (let index = 0; index < 40; index += 1) {
      const result = classify(silent, { state: 'Alive', reserveUsd: silent.reserveUsd, metrics: silent }, created(72), now, `seed${index}`);
      expect(result.code).toBe('STATE_DECLINING_VOLUME');
      expect(plain(result.why)).toMatch(/^No volume in the last 6h; 14 trades from 9 wallets/);
      const held = classify(silent, { state: 'Declining', reserveUsd: silent.reserveUsd, metrics: base() }, created(72), now, `seed${index}`);
      expect(plain(held.why)).toMatch(/no volume in the last 6h/i);
    }
  });

  it('a slowing pool that still trades gives its rate, never "no volume"', () => {
    const slow = base({ volume: { m5: 0, h1: 100, h6: 3000, h24: 48000 } });
    const result = classify(slow, { state: 'Alive', reserveUsd: slow.reserveUsd, metrics: slow }, created(72), now, 'slow');
    expect(result.code).toBe('STATE_DECLINING_VOLUME');
    expect(plain(result.why)).not.toMatch(/no volume/i);
    expect(plain(result.why)).toMatch(/%/);
  });

  it('a Golden reason names the setup, the six checks and the entries kept at the next snapshot', () => {
    const golden = screenerRows(1500, 7).find((row) => row.lens?.grade === 'Golden')!;
    expect(plain(golden.lens!.reason)).toMatch(/setup of .* passed all 6 checks and held at the next snapshot, with \d+ of \d+ large entries kept/);
    expect(plain(golden.why)).toMatch(/Held at the next snapshot: \d+ of \d+ large entries .* moved/);
  });
});

/** A Token Screener row built the way the server builds it. */
function screenerRows(count: number, seed: number): TokenRow[] {
  const samples = boundarySamples(count, seed);
  const rows = samples.map(({ metrics, previous, poolCreatedAt }, index): TokenRow => {
    const result = classify(metrics, previous, poolCreatedAt, now, `m${index}|${asOf.toISOString()}`);
    return {
      mint: `m${index}`, pool: `p${index}`, symbol: `T${index}`, name: `Token ${index}`, image: null, dex: 'raydium', launchpad: 'Pump.fun',
      sector: 'Meme', poolCreatedAt, firstSeenAt: asOf.toISOString(), sources: ['trending'], trendingRank: index % 3 === 0 ? null : index,
      metrics, state: result.state, previousState: previous?.state ?? null, changedAt: null, score: result.score, signals: result.signals,
      code: result.code, why: result.why, reason: result.why,
    };
  });
  const trending = rows.filter((row) => row.trendingRank != null);
  return rows.map((row) => {
    const lens = row.trendingRank != null && watchable(row) ? tokenLens(row, trending, asOf) : undefined;
    return { ...row, probe: probeExit(row.metrics.reserveUsd), ...(lens ? { lens } : {}) };
  });
}

describe('every Token Screener row says what its data says', () => {
  const rows = screenerRows(1500, 7);

  it('score, signals, state, code, floors, reference position, grade and Golden checks follow the rules', () => {
    for (const row of rows) expect(rowProblems(row), row.mint).toEqual([]);
  });

  it('covers every watch grade and every reference position level', () => {
    expect(new Set(rows.map((row) => row.lens?.grade).filter(Boolean))).toEqual(new Set(['Golden', 'Revival', 'Clean']));
    expect(new Set(rows.map((row) => row.probe!.level))).toEqual(new Set(['High', 'Medium', 'Low']));
  });

  it('the reference position sits at the exit limits inclusive', () => {
    expect(oracleProbe(m.positionProbeUsd / m.exit.high)).toBe('High');
    expect(oracleProbe(m.positionProbeUsd / m.exit.high - 1)).toBe('Medium');
    expect(oracleProbe(m.positionProbeUsd / m.exit.medium)).toBe('Medium');
    expect(oracleProbe(m.positionProbeUsd / m.exit.medium - 1)).toBe('Low');
    expect(oracleProbe(0)).toBe('Unknown');
    expect(oracleProbe(null)).toBe('Unknown');
  });

  it('every generated string is complete and passes the wording checks', () => {
    expect(rows.flatMap((row) => textProblems(row, row.mint))).toEqual([]);
  });

  it('a counter built from the rows equals the list it opens', () => {
    const trending = rows.filter((row) => row.trendingRank != null);
    for (const grade of ['Golden', 'Revival', 'Clean'] as const) {
      const listed = trending.filter((row) => row.lens?.grade === grade).length;
      expect(listed).toBe(trending.filter((row) => oracleGrade(row) === grade).length);
    }
  });
});

describe('the checks catch what would mislead a reader', () => {
  const [row] = screenerRows(30, 11).filter((item) => item.lens?.grade === 'Clean' || item.lens?.grade === 'Golden');

  it('a grade the rule does not give', () => {
    expect(rowProblems({ ...row, lens: { ...row.lens!, grade: row.lens!.grade === 'Golden' ? 'Clean' : 'Golden' } })).not.toEqual([]);
  });
  it('a score that does not count the fired signals', () => {
    expect(rowProblems({ ...row, score: row.score + 1 })).not.toEqual([]);
  });
  it('a state its rule code does not name', () => {
    expect(rowProblems({ ...row, state: 'Zombie' })).not.toEqual([]);
  });
  it('a reference position level that does not follow the limits', () => {
    expect(rowProblems({ ...row, probe: { share: 0.9, level: row.probe!.level === 'High' ? 'Low' : 'High' } })).not.toEqual([]);
  });
  it('an empty slot, forbidden wording or an empty reason', () => {
    expect(textProblems({ why: 'The 6h rate is undefined the earlier 18h.' })).not.toEqual([]);
    expect(textProblems({ why: 'This pool will rug soon.' })).not.toEqual([]);
    expect(textProblems({ why: '' })).not.toEqual([]);
    expect(textProblems({ name: 'BUY NOW!!!', symbol: 'A  B' })).toEqual([]);
  });
});
