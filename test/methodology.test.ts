import { describe, expect, it } from 'vitest';
import { methodology as m, states } from '../shared/methodology.ts';
import { plain } from '../shared/marks.ts';
import type { Metrics, State } from '../shared/types.ts';
import { check, forbidden, format } from '../server/copy/render.ts';
import { rates, volumeDecay } from '../server/copy/narratives.ts';
import { scoreOf, zombieSignals } from '../server/detectors/zombie.ts';
import { exitEstimate, exitLevel, probeExit } from '../server/exit.ts';
import { classify } from '../server/lifecycle/classify.ts';

/**
 * Rule-level tests of docs/METHODOLOGY.md: every cutoff fires at its parameter and not below it, the state rules apply
 * in their documented order, and seeded random observations hold the invariants every screen relies on.
 * All metrics here are synthetic.
 */

const now = Date.parse('2026-12-13T00:00:00Z');
const created = (hours: number) => new Date(now - hours * 3600000).toISOString();

/** A healthy synthetic pool: no signal fires, Alive. */
const base = (patch: Partial<Metrics> = {}): Metrics => ({
  priceUsd: 0.01, pricePath: [], priceChange24h: 0, marketCapUsd: 1e6, fdvUsd: 1e6, reserveUsd: 50000,
  volume: { m5: 100, h1: 2000, h6: 12000, h24: 48000 }, trades: { h1: 40, h6: 240, h24: 960 },
  buys24h: 500, sells24h: 460, wallets: { h1: 30, h6: 150, h24: 400 }, buyers24h: 260, sellers24h: 220,
  ...patch,
});
const hit = (metrics: Metrics, key: string, age = 48) => zombieSignals(metrics, undefined, age).find((signal) => signal.key === key)!;
const issues = (text: string) => check(plain(text), []).filter((problem) => problem !== 'number not traced to a slot');

describe('Zombie Detector cutoffs', () => {
  it('starts from a pool where no signal fires', () => {
    expect(scoreOf(zombieSignals(base(), undefined, 48))).toBe(0);
    expect(classify(base(), null, created(48), now, 's').state).toBe('Alive');
  });

  it('repetition fires at signals.repetition trades per wallet, not below', () => {
    const at = base({ trades: { h1: 1, h6: 1, h24: 400 * m.signals.repetition }, wallets: { h1: 1, h6: 150, h24: 400 } });
    const below = base({ trades: { h1: 1, h6: 1, h24: 400 * m.signals.repetition - 1 }, wallets: { h1: 1, h6: 150, h24: 400 } });
    expect(hit(at, 'repetition').hit).toBe(true);
    expect(hit(below, 'repetition').hit).toBe(false);
  });

  it('cycling fires at signals.cycling of wallets on both sides, not below', () => {
    const both = 400 * m.signals.cycling;
    expect(hit(base({ buyers24h: 200 + both / 2, sellers24h: 200 + both / 2 }), 'cycling').hit).toBe(true);
    expect(hit(base({ buyers24h: 200 + both / 2, sellers24h: 200 + both / 2 - 1 }), 'cycling').hit).toBe(false);
  });

  it('turnover fires at signals.turnover times the reserve, not below', () => {
    expect(hit(base({ volume: { m5: 0, h1: 0, h6: 12000, h24: 50000 * m.signals.turnover } }), 'turnover').hit).toBe(true);
    expect(hit(base({ volume: { m5: 0, h1: 0, h6: 12000, h24: 50000 * m.signals.turnover - 1 } }), 'turnover').hit).toBe(false);
  });

  it('no new participants needs the share, the recent volume, enough wallets and a full day of pool age', () => {
    const quiet = { wallets: { h1: 10, h6: 400 * m.signals.noExpansion, h24: 400 }, volume: { m5: 0, h1: 0, h6: 48000 * m.expansionVolume, h24: 48000 } };
    expect(hit(base(quiet), 'noExpansion').hit).toBe(true);
    expect(hit(base({ ...quiet, wallets: { h1: 10, h6: 400 * m.signals.noExpansion - 1, h24: 400 } }), 'noExpansion').hit).toBe(false);
    expect(hit(base({ ...quiet, volume: { m5: 0, h1: 0, h6: 48000 * m.expansionVolume - 1, h24: 48000 } }), 'noExpansion').hit).toBe(false);
    expect(hit(base(quiet), 'noExpansion', m.expansionAgeHours - 0.1).hit).toBe(false);
    expect(hit(base({ ...quiet, wallets: { h1: 1, h6: m.expansionWallets - 1, h24: m.expansionWallets - 1 } }), 'noExpansion').hit).toBe(false);
  });

  it('concentration needs a trade sample and fires at signals.concentration of its USD', () => {
    expect(hit(base(), 'concentration').value).toBeNull();
    const trades = (top: number) => [
      ...Array.from({ length: 5 }, (_, index) => ({ wallet: `w${index}`, usd: top / 5 })),
      // The rest spread thin, so no other wallet enters the top five.
      ...Array.from({ length: 100 }, (_, index) => ({ wallet: `r${index}`, usd: (100 - top) / 100 })),
    ].map((trade) => ({ ...trade, at: created(1), kind: 'buy' as const, tx: 'tx', amount: 1, priceUsd: 1 }));
    const signal = (top: number) => zombieSignals(base(), trades(top) as never, 48).find((item) => item.key === 'concentration')!;
    expect(signal(m.signals.concentration * 100).hit).toBe(true);
    expect(signal(m.signals.concentration * 100 - 1).hit).toBe(false);
  });

  it('never fires a signal on a missing input and says what is missing instead', () => {
    const empty = base({ reserveUsd: null, buyers24h: null, sellers24h: null, trades: { h1: null, h6: null, h24: null }, wallets: { h1: null, h6: null, h24: null } });
    for (const signal of zombieSignals(empty, undefined, 48)) {
      expect(signal.hit, signal.key).toBe(false);
      expect(signal.value, signal.key).toBeNull();
      expect(signal.evidence, signal.key).not.toBe('');
    }
  });
});

describe('state rules in documented order', () => {
  const zombie = base({ volume: { m5: 0, h1: 0, h6: 12000, h24: 50000 * m.signals.turnover }, trades: { h1: 1, h6: 1, h24: 400 * m.signals.repetition }, buyers24h: 400, sellers24h: 400 });

  it('Unknown without reserve or trade count', () => {
    expect(classify(base({ reserveUsd: null }), null, created(48), now).code).toBe('STATE_UNKNOWN_NO_DATA');
    expect(classify(base({ trades: { h1: null, h6: null, h24: null } }), null, created(48), now).code).toBe('STATE_UNKNOWN_NO_DATA');
  });

  it('Dormant at zero trades comes before the reserve floor', () => {
    expect(classify(base({ trades: { h1: 0, h6: 0, h24: 0 }, reserveUsd: 10 }), null, created(48), now).code).toBe('STATE_DORMANT');
  });

  it('the reserve floor comes before the trade floor and before Zombie', () => {
    expect(classify({ ...zombie, reserveUsd: m.minLifecycleReserve - 1 }, null, created(48), now).code).toBe('STATE_UNKNOWN_THIN_RESERVE');
    expect(classify({ ...base(), reserveUsd: m.minLifecycleReserve }, null, created(48), now).state).not.toBe('Unknown');
  });

  it('the trade floor applies at minTrades24h', () => {
    expect(classify(base({ trades: { h1: 1, h6: 1, h24: m.minTrades24h - 1 } }), null, created(48), now).code).toBe('STATE_UNKNOWN_FEW_TRADES');
    expect(classify(base({ trades: { h1: 1, h6: 5, h24: m.minTrades24h } }), null, created(48), now).code).not.toBe('STATE_UNKNOWN_FEW_TRADES');
  });

  it('Zombie at zombieScore signals, and the score is the count of fired signals', () => {
    const result = classify(zombie, null, created(48), now, 's');
    expect(result.score).toBeGreaterThanOrEqual(m.zombieScore);
    expect(result.state).toBe('Zombie');
    expect(result.score).toBe(result.signals.filter((signal) => signal.hit).length);
  });

  it('Zombie comes before Reviving and Declining', () => {
    const result = classify(zombie, { state: 'Dormant', reserveUsd: 500000, metrics: null }, created(48), now);
    expect(result.state).toBe('Zombie');
  });

  it('Reviving needs revivalRate, revivalWallets and a pool older than revivalAgeHours', () => {
    // 6h rate 3× the earlier 18h rate, half the wallets recent.
    const lively = base({ volume: { m5: 0, h1: 0, h6: 18000, h24: 36000 }, wallets: { h1: 10, h6: 200, h24: 400 } });
    const { rateRatio, walletShare } = rates(lively);
    expect(rateRatio!).toBeGreaterThanOrEqual(m.revivalRate);
    expect(walletShare!).toBeGreaterThanOrEqual(m.revivalWallets);
    expect(classify(lively, { state: 'Dormant', reserveUsd: 50000 }, created(48), now).code).toBe('STATE_REVIVING');
    expect(classify(lively, { state: 'Alive', reserveUsd: 50000 }, created(48), now).code).not.toBe('STATE_REVIVING');
    expect(classify(lively, { state: 'Dormant', reserveUsd: 50000 }, created(m.revivalAgeHours - 1), now).code).not.toBe('STATE_REVIVING');
  });

  it('Declining on a reserve drop of reserveDrop between snapshots, not less', () => {
    expect(classify(base({ reserveUsd: 50000 * (1 - m.reserveDrop) }), { state: 'Alive', reserveUsd: 50000 }, created(48), now).code).toBe('STATE_DECLINING_RESERVE');
    expect(classify(base({ reserveUsd: 50000 * (1 - m.reserveDrop) + 100 }), { state: 'Alive', reserveUsd: 50000 }, created(48), now).code).toBe('STATE_ALIVE');
  });

  it('volume decay sits at declineRate and holds at declineHoldRate', () => {
    expect(volumeDecay(base({ volume: { m5: 0, h1: 0, h6: 48000 / 4 * m.declineRate, h24: 48000 } }))).toBe(true);
    expect(volumeDecay(base({ volume: { m5: 0, h1: 0, h6: 48000 / 4 * m.declineRate + 1, h24: 48000 } }))).toBe(false);
    expect(volumeDecay(base({ volume: { m5: 0, h1: 0, h6: 48000 / 4 * m.declineHoldRate, h24: 48000 } }), m.declineHoldRate)).toBe(true);
  });

  it('a young pool does not decline on volume', () => {
    const slow = base({ volume: { m5: 0, h1: 0, h6: 2000, h24: 48000 } });
    expect(classify(slow, { state: 'Declining', reserveUsd: 50000, metrics: slow }, created(m.declineAgeHours - 1), now).code).toBe('STATE_ALIVE');
  });
});

describe('Exit Capacity', () => {
  it('levels sit at exit.high and exit.medium inclusive', () => {
    expect(exitLevel(0)).toBe('High');
    expect(exitLevel(m.exit.high)).toBe('High');
    expect(exitLevel(m.exit.high + 1e-9)).toBe('Medium');
    expect(exitLevel(m.exit.medium)).toBe('Medium');
    expect(exitLevel(m.exit.medium + 1e-9)).toBe('Low');
    for (const value of [null, Number.NaN, Number.POSITIVE_INFINITY, -0.1]) expect(exitLevel(value)).toBe('Unknown');
  });

  it('never improves as the position grows', () => {
    const rank = { High: 0, Medium: 1, Low: 2, Unknown: 3 } as const;
    let last = 0;
    for (let share = 0; share < 2; share += 0.005) {
      const level = rank[exitLevel(share)];
      expect(level).toBeGreaterThanOrEqual(last);
      last = level;
    }
  });

  it('sizes the reference position the same way for every reserve', () => {
    expect(probeExit(null)).toEqual({ usd: m.positionProbeUsd, share: null, level: 'Unknown' });
    expect(probeExit(0).level).toBe('Unknown');
    expect(probeExit(m.positionProbeUsd / m.exit.high).level).toBe('High');
    expect(probeExit(m.positionProbeUsd / m.exit.medium).level).toBe('Medium');
    expect(probeExit(m.positionProbeUsd / m.exit.medium - 1).level).toBe('Low');
  });

  it('skips liquidity accounts and prints the share it classified', () => {
    const exit = exitEstimate({
      top: [{ value: 40000, percentage: 40, label: 'Raydium LP' }, { value: 3000, percentage: 3, label: null }],
      top10Percent: null, marketCapUsd: 100000, fdvUsd: null,
    }, 50000, 's');
    expect(exit.holderValueUsd).toBe(3000);
    expect(exit.level).toBe(exitLevel(3000 / 50000));
    expect(plain(exit.headline)).toContain(format({ kind: 'pct', value: 3000 / 50000 }));
    expect(exit.text).toMatch(/estimate by reserve/i);
  });

  it('explains why the reference grade does not carry over to a holder-sized position', () => {
    const reserve = 859195;
    const exit = exitEstimate({
      top: [{ value: 517774, percentage: 22, label: null }],
      top10Percent: null, marketCapUsd: null, fdvUsd: null,
    }, reserve, 'illustrative-exit-comparison');
    expect(probeExit(reserve).level).toBe('High');
    expect(exit.level).toBe('Low');
    expect(exit.shareOfReserve).toBeCloseTo(0.603, 3);
    expect(plain(exit.text)).toContain('$1K reference: High. About $517.8K at holder size: Low.');
    expect(plain(exit.text)).toContain('use its own grade to assess liquidity at that size');
    expect(exit.text).toMatch(/estimate by reserve/i);
    expect(exit.text).not.toMatch(/price move|price impact/i);
  });

  it('is Unknown with no holder input and says so', () => {
    const exit = exitEstimate({ top: null, top10Percent: null, marketCapUsd: null, fdvUsd: null }, 50000, 's');
    expect(exit.level).toBe('Unknown');
    expect(exit.text).not.toBe('');
  });
});

describe('text says what the numbers say', () => {
  const zombie = base({ volume: { m5: 0, h1: 0, h6: 12000, h24: 812345 }, trades: { h1: 1, h6: 1, h24: 3171 }, buyers24h: 380, sellers24h: 370 });
  const result = classify(zombie, null, created(48), now, 'mint|t');

  it('each fired signal prints its own value, formatted as everywhere else', () => {
    const values: Record<string, string> = {
      repetition: format({ kind: 'num', value: 3171 / 400 }),
      cycling: format({ kind: 'pct', value: (380 + 370 - 400) / 400 }),
      turnover: format({ kind: 'x', value: 812345 / 50000 }),
    };
    for (const signal of result.signals.filter((item) => item.hit)) {
      expect(plain(signal.evidence), signal.key).toContain(values[signal.key]);
    }
  });

  it('the Zombie reason counts the signals and carries the caveat', () => {
    expect(result.state).toBe('Zombie');
    expect(plain(result.why)).toContain(`${result.score} of ${m.signalCount}`);
    expect(result.why).toMatch(/signals/i);
  });
});

/** Deterministic pseudo-random numbers (mulberry32), so a failure replays. */
function random(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('invariants over seeded random observations', () => {
  const next = random(20261213);
  const maybe = (value: number) => (next() < 0.06 ? null : value);
  const span = (low: number, high: number) => Math.round(low * (high / low) ** next());
  const samples = Array.from({ length: 3000 }, () => {
    const wallets24 = span(1, 20000);
    const trades24 = next() < 0.05 ? 0 : span(1, 200000);
    const volume24 = span(1, 5e7);
    const metrics = base({
      reserveUsd: maybe(span(10, 5e7)),
      volume: { m5: 0, h1: 0, h6: maybe(Math.round(volume24 * next())), h24: maybe(volume24) },
      trades: { h1: 0, h6: Math.round(trades24 * next()), h24: maybe(trades24) },
      wallets: { h1: 0, h6: maybe(Math.round(wallets24 * next())), h24: maybe(wallets24) },
      buyers24h: maybe(Math.round(wallets24 * next())), sellers24h: maybe(Math.round(wallets24 * next())),
    });
    // A share of samples carries a hold read after a Golden setup, so the Golden branch is reached.
    const golden = next() < 0.15;
    if (golden) Object.assign(metrics, {
      reserveUsd: span(m.golden.minReserve, 5e7),
      golden: {
        read: 'hold', readAt: new Date(now).toISOString(), from: new Date(now - 900000).toISOString(), to: new Date(now).toISOString(), trades: 50, complete: true,
        setupAt: new Date(now - 900000).toISOString(), flow1h: null, flow6h: null, holders: null, holderChange: null, reserveChange: next() < 0.8 ? 0 : -0.5,
        entries: [{ wallet: 'A', boughtUsd: 1000, soldUsd: 0, entryShare: 0.02 }, { wallet: 'B', boughtUsd: 1000, soldUsd: 0, entryShare: 0.02 }],
      },
    });
    const previousState = states[Math.floor(next() * states.length)] as State;
    const previous = golden ? { state: 'Alive' as State, code: 'STATE_ALIVE_GOLDEN_SETUP' as const, reserveUsd: metrics.reserveUsd, metrics: null }
      : next() < 0.3 ? null : { state: previousState, reserveUsd: maybe(span(10, 5e7)), metrics: next() < 0.5 ? base() : null };
    return { metrics, previous, poolCreatedAt: next() < 0.1 ? null : created(next() * 24 * 30), seed: `r${next()}` };
  });

  it('classifies every observation into one of the six states with a matching rule code', () => {
    for (const { metrics, previous, poolCreatedAt, seed } of samples) {
      const result = classify(metrics, previous, poolCreatedAt, now, seed);
      expect(states).toContain(result.state);
      expect(result.code.startsWith(`STATE_${result.state.toUpperCase()}`), result.code).toBe(true);
      expect(result.score).toBe(scoreOf(result.signals));
      expect(result.score).toBeLessThanOrEqual(m.signalCount);
    }
  });

  it('only calls Zombie on classified inputs with zombieScore signals, and every Zombie with that score is Zombie', () => {
    for (const { metrics, previous, poolCreatedAt, seed } of samples) {
      const result = classify(metrics, previous, poolCreatedAt, now, seed);
      const eligible = metrics.reserveUsd != null && metrics.trades.h24 != null && metrics.trades.h24 > 0
        && metrics.reserveUsd >= m.minLifecycleReserve && metrics.trades.h24 >= m.minTrades24h;
      expect(result.state === 'Zombie').toBe(eligible && result.score >= m.zombieScore);
    }
  });

  it('writes a non-empty reason that passes the wording checks, with the Zombie caveat', () => {
    for (const { metrics, previous, poolCreatedAt, seed } of samples) {
      const result = classify(metrics, previous, poolCreatedAt, now, seed);
      expect(result.why).not.toBe('');
      expect(plain(result.why)).not.toMatch(/undefined|NaN|null|Infinity|\{\{/);
      expect(issues(result.why), result.why).toEqual([]);
      expect(forbidden.test(plain(result.why))).toBe(false);
      if (result.state === 'Zombie') expect(result.why).toMatch(/signals/i);
    }
  });


  it('is deterministic for a seed', () => {
    for (const { metrics, previous, poolCreatedAt, seed } of samples.slice(0, 300)) {
      expect(classify(metrics, previous, poolCreatedAt, now, seed)).toEqual(classify(metrics, previous, poolCreatedAt, now, seed));
    }
  });

  it('more volume against the same reserve never turns turnover off', () => {
    for (const { metrics } of samples.slice(0, 500)) {
      if (!hit(metrics, 'turnover').hit) continue;
      const more = { ...metrics, volume: { ...metrics.volume, h24: metrics.volume.h24! * 2 } };
      expect(hit(more, 'turnover').hit).toBe(true);
    }
  });

  it('every observation yields an Exit level for the reference position that matches its share', () => {
    for (const { metrics } of samples) {
      const probe = probeExit(metrics.reserveUsd);
      expect(probe.level).toBe(exitLevel(probe.share));
      if (metrics.reserveUsd) expect(probe.share).toBeCloseTo(m.positionProbeUsd / metrics.reserveUsd, 12);
    }
  });

  it('keeps the six states reachable', () => {
    const seen = new Set(samples.map(({ metrics, previous, poolCreatedAt, seed }) => classify(metrics, previous, poolCreatedAt, now, seed).state));
    // Reviving needs a narrow window; it is covered by its own rule test above.
    for (const state of states.filter((item) => item !== 'Reviving')) expect(seen, state).toContain(state);
  });
});

it('STATE-01 separates extreme absolute volume from reserve-relative turnover and repetition', () => {
  const ordinary = base();
  const scaled = base({
    reserveUsd: ordinary.reserveUsd! * 100,
    volume: { ...ordinary.volume, h24: ordinary.volume.h24! * 100 },
    trades: { ...ordinary.trades, h24: ordinary.trades.h24! * 100 },
    wallets: { ...ordinary.wallets, h24: ordinary.wallets.h24! * 100 },
  });
  for (const key of ['turnover', 'repetition']) {
    expect(hit(scaled, key)).toMatchObject({ value: hit(ordinary, key).value, hit: hit(ordinary, key).hit });
  }
});

it('STATE-02 keeps a first slow window Alive and records decline when the same decay repeats', () => {
  const slow = base({ volume: { m5: null, h1: null, h6: 100, h24: 2400 } });
  const read = (metrics: Metrics) => classify(slow, { state: 'Alive', reserveUsd: slow.reserveUsd, metrics }, created(72), now);
  expect(read(base())).toMatchObject({ state: 'Alive', code: 'STATE_ALIVE' });
  expect(read(slow)).toMatchObject({ state: 'Declining', code: 'STATE_DECLINING_VOLUME' });
});
