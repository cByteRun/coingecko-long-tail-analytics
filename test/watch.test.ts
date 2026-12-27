import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import { plain } from '../shared/marks.ts';
import type { GoldenEvidence, Metrics, State, StateCode, TokenRow } from '../shared/types.ts';
import { check, forbidden } from '../server/copy/render.ts';
import { templates } from '../server/copy/templates.ts';
import { goldenChecks, measures, pickWatch, rankOf, standsOut, watchable, watchCoverage, watchGrade, watchLens, tokenLens } from '../server/copy/watch.ts';
import { classify } from '../server/lifecycle/classify.ts';

/**
 * Tokens to watch (docs/CONCEPT.md#cohorts-and-daily-research): the grade, the Golden conditions at their parameters,
 * the edition ranks behind "what makes it interesting", and the generated text. All metrics are synthetic.
 */

const asOf = new Date('2026-12-13T00:00:00Z');
const now = asOf.getTime();
const created = (hours: number) => new Date(now - hours * 3600000).toISOString();

/** Golden evidence of a setup read that passes every trade check (synthetic). */
const evidence = (patch: Partial<GoldenEvidence> = {}): GoldenEvidence => ({
  read: 'setup', readAt: asOf.toISOString(), from: new Date(now - 6 * 3600000).toISOString(), to: asOf.toISOString(), trades: 500, complete: true,
  setupAt: asOf.toISOString(),
  flow1h: { buyUsd: 1300, sellUsd: 1000, wallets: 60, twoWay: 6 }, flow6h: { buyUsd: 13000, sellUsd: 10000, wallets: 400, twoWay: 40 },
  entries: [{ wallet: 'W1', boughtUsd: 4000, soldUsd: 0, entryShare: 0.02 }, { wallet: 'W2', boughtUsd: 3500, soldUsd: 300, entryShare: 0.0175 }],
  holders: 5000, holderChange: 0.05, ...patch,
});
/** The same evidence as a hold read at the next snapshot, entries kept and the reserve flat. */
const held = (patch: Partial<GoldenEvidence> = {}) => evidence({ read: 'hold', reserveChange: 0, ...patch });

/** A synthetic pool that meets every Golden check at a setup read. */
const golden = (patch: Partial<Metrics> = {}): Metrics => ({
  priceUsd: 0.01, pricePath: [], priceChange24h: 12, marketCapUsd: 1e6, fdvUsd: 1e6, reserveUsd: 200000,
  volume: { m5: 100, h1: 2000, h6: 12000, h24: 48000 }, trades: { h1: 40, h6: 400, h24: 2400 },
  buys24h: 1300, sells24h: 1100, wallets: { h1: 300, h6: 600, h24: 1500 },
  buyers24h: 800, sellers24h: 700, golden: evidence(),
  ...patch,
});

let serial = 0;
function token(metrics: Metrics, ageHours = 24 * 30, patch: Partial<TokenRow> = {}, previous: State | null = null, previousCode: StateCode | null = null): TokenRow {
  const poolCreatedAt = created(ageHours);
  const result = classify(metrics, previous ? { state: previous, code: previousCode, reserveUsd: metrics.reserveUsd, metrics: { ...metrics, golden: evidence() } } : null, poolCreatedAt, now, 'seed');
  const mint = `Mint${++serial}`;
  return {
    mint, pool: `Pool${serial}`, symbol: `T${serial}`, name: `Token ${serial}`, image: null, dex: 'raydium', launchpad: 'none',
    sector: 'Meme', poolCreatedAt, firstSeenAt: poolCreatedAt, sources: ['trending'], trendingRank: serial,
    metrics, state: result.state, previousState: null, changedAt: null, score: result.score, signals: result.signals,
    code: result.code, why: result.why, reason: result.why, ...patch,
  };
}

const issues = (text: string) => check(plain(text), []).filter((problem) => problem !== 'number not traced to a slot');

describe('Golden conditions (v0.14)', () => {
  it('a setup read meeting every check reads Alive with the setup code, not yet Golden', () => {
    const row = token(golden());
    expect(row.state).toBe('Alive');
    expect(row.code).toBe('STATE_ALIVE_GOLDEN_SETUP');
    expect(goldenChecks(row)).toEqual({ signals: true, exit: true, flow: true, twoWay: true, entries: true, holders: true });
    expect(watchGrade(row)).toBe('Clean');
  });

  it('the next snapshot confirms the setup when the entries hold and the reserve stays within reserveDrop', () => {
    const row = token(golden({ golden: held() }), 24 * 30, {}, 'Alive', 'STATE_ALIVE_GOLDEN_SETUP');
    expect(row.state).toBe('Golden');
    expect(watchGrade(row)).toBe('Golden');
    const edge = token(golden({ golden: held({ reserveChange: -m.golden.reserveDrop }) }), 24 * 30, {}, 'Alive', 'STATE_ALIVE_GOLDEN_SETUP');
    expect(edge.state).toBe('Golden');
  });

  it('the confirmation fails on a sold entry, a reserve drop or a partial read', () => {
    const sold = held({ entries: [{ wallet: 'W1', boughtUsd: 4000, soldUsd: 4000 * (1 - m.golden.holdConviction) + 1, entryShare: 0.02 }, { wallet: 'W2', boughtUsd: 3500, soldUsd: 0, entryShare: 0.0175 }] });
    for (const g of [sold, held({ reserveChange: -m.golden.reserveDrop - 0.001 }), held({ complete: false })]) {
      const row = token(golden({ golden: g }), 24 * 30, {}, 'Alive', 'STATE_ALIVE_GOLDEN_SETUP');
      expect(row.state).toBe('Alive');
      expect(row.code).toBe('STATE_ALIVE_GOLDEN_LOST');
      expect(plain(row.why)).toMatch(/did not hold/);
    }
  });

  it('a Golden token stays Golden while the hold passes and returns to Alive on the first failure', () => {
    expect(token(golden({ golden: held() }), 24 * 30, {}, 'Golden').state).toBe('Golden');
    const lost = token(golden({ golden: held({ reserveChange: -0.2 }) }), 24 * 30, {}, 'Golden');
    expect([lost.state, lost.code]).toEqual(['Alive', 'STATE_ALIVE_GOLDEN_LOST']);
  });

  it('a setup needs a fresh read: evidence carried from an earlier snapshot is not a setup', () => {
    const stale = token(golden({ golden: evidence({ readAt: new Date(now - 30 * 60000).toISOString() }) }));
    expect(stale.code).toBe('STATE_ALIVE');
  });

  it('each trade check fails at its cutoff and a missing read never passes', () => {
    const at = (flow: number) => ({ buyUsd: 1000 * (1 + flow), sellUsd: 1000, wallets: 100, twoWay: 10 });
    expect(goldenChecks(token(golden({ golden: evidence({ flow1h: at(m.golden.flowEdge) }) }))).flow).toBe(true);
    expect(goldenChecks(token(golden({ golden: evidence({ flow1h: at(m.golden.flowEdge - 0.01) }) }))).flow).toBe(false);
    const twoWay = (share: number) => evidence({ flow6h: { buyUsd: 13000, sellUsd: 10000, wallets: 100, twoWay: share * 100 } });
    expect(goldenChecks(token(golden({ golden: twoWay(m.golden.maxTwoWay) }))).twoWay).toBe(false);
    expect(goldenChecks(token(golden({ golden: evidence({ holderChange: m.golden.holderGrowth - 0.001 }) }))).holders).toBe(false);
    expect(goldenChecks(token(golden({ golden: evidence({ entries: [] }) }))).entries).toBe(false);
    const partial = goldenChecks(token(golden({ golden: evidence({ complete: false }) })));
    expect([partial.flow, partial.twoWay, partial.entries]).toEqual([false, false, false]);
    const none = goldenChecks(token(golden({ golden: undefined })));
    expect([none.flow, none.twoWay, none.entries, none.holders]).toEqual([false, false, false, false]);
  });

  it('exit: a reserve of minReserve passes, a thinner one fails', () => {
    expect(goldenChecks(token(golden({ reserveUsd: m.golden.minReserve }))).exit).toBe(true);
    expect(goldenChecks(token(golden({ reserveUsd: m.golden.minReserve - 1 }))).exit).toBe(false);
  });

  it('signals: more than maxSignals fired signals fails', () => {
    const row = token(golden({ volume: { m5: 0, h1: 0, h6: 12000 * 40, h24: 200000 * m.signals.turnover } }));
    expect(row.score).toBe(m.golden.maxSignals + 1);
    expect(goldenChecks(row).signals).toBe(false);
    expect(row.code).toBe('STATE_ALIVE');
  });

  it('a single read without history is not Reviving on a rising rate alone', () => {
    const reviving = golden({ volume: { m5: 0, h1: 4000, h6: 24000, h24: 30000 }, wallets: { h1: 300, h6: 900, h24: 2000 }, buyers24h: 600, sellers24h: 700 });
    expect(token(reviving, 48).state).toBe('Alive');
  });

  it('a Reviving token short of Golden is graded Revival', () => {
    const reviving = golden({ volume: { m5: 0, h1: 4000, h6: 24000, h24: 30000 }, wallets: { h1: 300, h6: 900, h24: 2000 }, buyers24h: 600, sellers24h: 700 });
    const row = token(reviving, 48, {}, 'Declining');
    expect(row.state).toBe('Reviving');
    expect(watchGrade(row)).toBe('Revival');
  });
});

describe('Watchlist selection', () => {
  it('reports depth and Golden counts across all candidates before limiting the watchlist', () => {
    const peers = Array.from({ length: m.watch.rows + 1 }, () => token(golden({ golden: held() }), 24 * 30, {}, 'Golden'));
    const setup = token(golden());
    const unknown = token(golden(), 24, { state: 'Unknown' });
    const coverage = watchCoverage([...peers, setup, unknown], asOf);
    expect(coverage).toMatchObject({ candidates: peers.length + 1, exitHigh: peers.length + 1, golden: peers.length });
    expect(plain(coverage?.text ?? '')).toContain(`${peers.length} of ${peers.length + 1} were Golden`);
  });

  it('lists only Reviving or Alive tokens with at most watchScore signals, Golden first, at most watch.rows', () => {
    const rows = [
      token(golden({ priceChange24h: 90 })),
      token(golden({ priceChange24h: 5, golden: held() }), 24 * 30, {}, 'Golden'),
      token(golden({ priceChange24h: 50, golden: held() }), 24 * 30, {}, 'Golden'),
      token(golden({ reserveUsd: 500 })),
      token(golden({ priceChange24h: 70, buyers24h: 10, sellers24h: 700 })),
      token(golden({ priceChange24h: 60 })),
    ];
    const picked = pickWatch(rows);
    expect(picked.length).toBeLessThanOrEqual(m.watch.rows);
    expect(picked.every(watchable)).toBe(true);
    const grades = picked.map(watchGrade);
    expect(grades.slice(0, 2)).toEqual(['Golden', 'Golden']);
    expect(picked[0].metrics.priceChange24h).toBe(50);
    expect(grades.indexOf('Clean')).toBeGreaterThan(grades.lastIndexOf('Golden'));
    expect(picked.some((row) => row.state === 'Unknown')).toBe(false);
  });
});

describe('Edition ranks', () => {
  it('rank 1 is the largest value; ties share a rank; missing values are not counted', () => {
    expect(rankOf(10, [10, 5, null, 10, 1])).toEqual({ rank: 1, of: 4 });
    expect(rankOf(5, [10, 5, null, 10, 1])).toEqual({ rank: 3, of: 4 });
    expect(rankOf(null, [1, 2])).toBeNull();
    expect(rankOf(1, [null])).toBeNull();
  });

  it('a rank stands out within the top standoutShare, and never rounds to zero places', () => {
    const of = 40;
    const cut = Math.floor(of * m.watch.standoutShare);
    expect(standsOut({ rank: cut, of })).toBe(true);
    expect(standsOut({ rank: cut + 1, of })).toBe(false);
    expect(standsOut({ rank: 1, of: 2 })).toBe(true);
  });

  it('recent wallet share is not ranked for pools younger than expansionAgeHours', () => {
    const fresh = measures.find((measure) => measure.key === 'fresh')!;
    expect(fresh.value(token(golden(), m.expansionAgeHours - 1), now)).toBeNull();
    expect(fresh.value(token(golden(), m.expansionAgeHours + 1), now)).toBeCloseTo(600 / 1500);
  });
});

/** mulberry32: seeded, so every run reads the same editions. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Watch lens on seeded editions', () => {
  const next = random(20261213);
  const pick = <T,>(options: T[]) => options[Math.floor(next() * options.length)];
  const maybe = (value: number) => (next() < 0.08 ? null : value);
  const editions = Array.from({ length: 25 }, () => Array.from({ length: 40 }, () => {
    const h24 = Math.round(50 + next() * 3000);
    const h6 = Math.round(h24 * (0.1 + next() * 0.8));
    const volume24 = 1000 + next() * 2e6;
    const sellers = Math.round(h24 * (0.3 + next() * 0.5));
    return token({
      priceUsd: 0.01, pricePath: [], priceChange24h: maybe(-80 + next() * 400), marketCapUsd: 1e6, fdvUsd: 1e6,
      reserveUsd: maybe(1500 + next() * 2e6),
      volume: { m5: 0, h1: volume24 / 30, h6: volume24 * pick([0.1, 0.25, 0.4, 0.7]), h24: volume24 },
      trades: { h1: 10, h6: 100, h24: Math.round(h24 * (1 + next() * 4)) },
      buys24h: 1, sells24h: 1,
      wallets: { h1: Math.round(h6 / 4), h6: maybe(h6), h24: maybe(h24) },
      buyers24h: maybe(Math.round(sellers * (0.6 + next() * 0.9))), sellers24h: maybe(sellers),
      // Some tokens carry a hold read after a setup, so editions hold Golden tokens too.
      ...(serial % 5 === 1 ? { golden: held({ reserveChange: pick([0, -0.02, -0.2]) }) } : {}),
    }, pick([6, 30, 24 * 3, 24 * 40, 24 * 300]), {}, serial % 3 === 0 ? 'Declining' : serial % 5 === 1 ? 'Alive' : null, serial % 5 === 1 ? 'STATE_ALIVE_GOLDEN_SETUP' : null);
  }));

  const lenses = editions.flatMap((edition) => edition.filter(watchable).map((row) => ({ row, edition, lens: watchLens(row, edition, asOf) })));

  it('covers every grade', () => {
    expect(new Set(lenses.map(({ lens }) => lens.grade))).toEqual(new Set(['Golden', 'Revival', 'Clean']));
  });

  it('the grade follows the rule, and a Golden token meets every check', () => {
    for (const { row, lens } of lenses) {
      expect(lens.grade).toBe(watchGrade(row));
      expect(lens.grade === 'Golden').toBe(row.state === 'Golden');
      if (lens.grade === 'Golden') expect(lens.checks.every((item) => item.met)).toBe(true);
      expect(Object.fromEntries(lens.checks.map((item) => [item.key, item.met]))).toEqual(goldenChecks(row));
    }
  });

  it('the reason is never empty and counts the missed conditions', () => {
    for (const { lens } of lenses) {
      expect(lens.reason.length).toBeGreaterThan(0);
      const missed = lens.checks.filter((item) => !item.met).length;
      const said = /Short of Golden on \D*(\d+)\D* of \D*(\d+)/.exec(plain(lens.reason));
      if (lens.grade === 'Golden' || missed === 0) expect(said).toBeNull();
      else expect(said && [Number(said[1]), Number(said[2])]).toEqual([missed, lens.checks.length]);
    }
  });

  it('standouts are real edition ranks within the top share, best first, at most standoutsMax', () => {
    for (const { row, edition, lens } of lenses) {
      expect(lens.standouts.length).toBeLessThanOrEqual(m.watch.standoutsMax);
      const shares = lens.standouts.map((item) => item.rank / item.of);
      expect([...shares].sort((a, b) => a - b)).toEqual(shares);
      for (const item of lens.standouts) {
        const measure = measures.find((entry) => entry.key === item.key)!;
        expect(rankOf(measure.value(row, now), edition.map((peer) => measure.value(peer, now)))).toEqual({ rank: item.rank, of: item.of });
        expect(standsOut(item)).toBe(true);
        expect(plain(item.text)).toContain(`#${item.rank} of ${item.of}`);
      }
    }
  });

  it('the interest line counts every standout measure, or says none stands out', () => {
    for (const { row, edition, lens } of lenses) {
      const all = measures.filter((measure) => {
        const place = rankOf(measure.value(row, now), edition.map((peer) => measure.value(peer, now)));
        return place && standsOut(place);
      }).length;
      const text = plain(lens.interest);
      if (all === 0) expect(text).toMatch(/^No measure ranks/);
      else expect(text).toContain(`on ${all} of ${measures.length} measures`);
    }
  });

  it('all text passes the wording checks and renders the same twice', () => {
    for (const { row, edition, lens } of lenses) {
      for (const text of [lens.reason, lens.interest, ...lens.checks.map((item) => item.text), ...lens.standouts.map((item) => item.text)]) {
        expect(text).not.toBe('');
        expect(issues(text)).toEqual([]);
        expect(forbidden.test(plain(text))).toBe(false);
      }
      expect(watchLens(row, edition, asOf)).toEqual(lens);
    }
  });
});

describe('Watch templates', () => {
  const has = (code: string, context: string) => templates.some((entry) => entry.code === code && entry.context === context);
  it('every measure has a tag, a standout line and a meaning', () => {
    for (const { key } of measures) for (const context of ['watch_tag', 'watch_standout', 'watch_meaning']) expect(has(`STAND_${key.toUpperCase()}`, context), `${key} ${context}`).toBe(true);
  });
  it('every Golden condition has a check line and a name', () => {
    for (const key of ['SIGNALS', 'EXIT', 'FLOW', 'TWOWAY', 'ENTRIES', 'HOLDERS']) for (const context of ['watch_check', 'watch_condition']) expect(has(`WATCH_CHECK_${key}`, context)).toBe(true);
  });
});

describe('Token lens on Token Screener and Token Autopsy', () => {
  const peers = Array.from({ length: 12 }, (_, index) => token(golden({ wallets: { h1: 10, h6: 50, h24: 100 + index * 50 }, priceChange24h: index })));

  it('a token on the watchlist keeps the Daily Research grade and reason', () => {
    const row = token(golden());
    const lens = tokenLens(row, [...peers, row], asOf);
    const edition = watchLens(row, [...peers, row], asOf);
    expect(lens).toMatchObject({ grade: edition.grade, listed: true, trending: true, reason: edition.reason, standouts: edition.standouts });
  });

  it('a token outside the watchlist gets no grade, even when every Golden check is met', () => {
    const declining = token(golden(), 24 * 30, { state: 'Declining' });
    expect(Object.values(goldenChecks(declining)).every(Boolean)).toBe(true);
    const lens = tokenLens(declining, [...peers, declining], asOf);
    expect(lens.grade).toBeNull();
    expect(lens.listed).toBe(false);
    expect(plain(lens.reason)).toMatch(/^Not on the watchlist: it is Declining/);
    expect(lens.checks.every((item) => item.met)).toBe(true);
  });

  it('an Alive token above watchScore names its signal count', () => {
    const row = token(golden(), 24 * 30, { score: m.watchScore + 1 });
    expect(plain(tokenLens(row, peers, asOf).reason)).toContain(`${m.watchScore + 1} of ${m.signalCount} Zombie signals`);
  });

  it('a watchable token outside the trending set is ranked against it and says so', () => {
    const row = token(golden({ golden: held() }), 24 * 30, { trendingRank: null }, 'Golden');
    const lens = tokenLens(row, peers, asOf);
    expect(lens.trending).toBe(false);
    expect(lens.grade).toBe('Golden');
    expect(plain(lens.reason)).toContain(`compare it with the ${peers.length + 1} trending tokens`);
    for (const item of lens.standouts) expect(item.of).toBeLessThanOrEqual(peers.length + 1);
  });

  it('text passes the wording checks for every state', () => {
    for (const state of ['Alive', 'Declining', 'Zombie', 'Dormant', 'Reviving', 'Unknown'] as const) {
      const lens = tokenLens(token(golden(), 24 * 30, { state }), peers, asOf);
      for (const text of [lens.reason, lens.interest]) {
        expect(text).not.toBe('');
        expect(issues(text)).toEqual([]);
      }
    }
  });
});
