import { methodology as m } from '../../shared/methodology.ts';
import type { GoldenHold, Metrics, State, TokenRow } from '../../shared/types.ts';
import { goldenChecks } from '../copy/watch.ts';
import { probeExit } from '../exit.ts';
import { fisherGreater } from '../forward.ts';
import { say, slot } from '../copy/render.ts';

/**
 * Golden and Alive retention, docs/METHODOLOGY.md#does-golden-hold-alive. One observation per token: its first
 * Golden reading in Alive, else its first Alive reading, that has a later reading `goldenHold.hours` on (within
 * `goldenHold.toleranceHours`). The tokens are split by whether all four Golden checks passed at that reading, and compared on whether the later reading is still Alive.
 * The comparable pair keeps only tokens at Exit High, since depth is one of the Golden checks.
 * Exploratory: the current rules are re-applied to stored history, and the test was not registered before the data.
 */
export interface HoldRow {
  mint: string; t: number; state: State; score: number;
  reserve: number | null; wallets24: number | null; buyers: number | null; sellers: number | null;
}

interface Group { n: number; held: number }
/** One token's picked reading: whether all four Golden checks passed, whether it was at Exit High, and whether the later reading was Alive. */
export interface HoldPick { golden: boolean; high: boolean; held: boolean }

export function goldenHold(rows: HoldRow[], seed: string): GoldenHold {
  return holdSummary(holdPicks(rows), seed);
}

/** The picked reading of each token, from stored rows. `goldenPicks` in store.ts applies the same rule in SQL. */
export function holdPicks(rows: HoldRow[]): HoldPick[] {
  const h = 3600000;
  const span = m.goldenHold.hours * h;
  const tolerance = m.goldenHold.toleranceHours * h;
  const byMint = new Map<string, HoldRow[]>();
  for (const row of rows) {
    const list = byMint.get(row.mint) ?? [];
    list.push(row);
    byMint.set(row.mint, list);
  }
  const picks: HoldPick[] = [];
  for (const list of byMint.values()) {
    list.sort((a, b) => a.t - b.t);
    let later = 0;
    // Alive readings that have a later reading at the horizon; the token's first Golden one is taken, else its first.
    const readable: { row: HoldRow; next: HoldRow; golden: boolean }[] = [];
    for (const row of list) {
      // Golden is a stronger Alive since v0.13: both count as Alive here.
      if (row.state !== 'Alive' && row.state !== 'Golden') continue;
      while (later < list.length && list[later].t < row.t + span) later++;
      const next = list[later];
      if (!next || next.t > row.t + span + tolerance) continue;
      const metrics = { reserveUsd: row.reserve, wallets: { h24: row.wallets24 }, buyers24h: row.buyers, sellers24h: row.sellers } as Metrics;
      readable.push({ row, next, golden: Object.values(goldenChecks({ score: row.score, metrics } as TokenRow)).every(Boolean) });
    }
    const pick = readable.find((entry) => entry.golden) ?? readable[0];
    if (!pick) continue;
    picks.push({ golden: pick.golden, high: probeExit(pick.row.reserve).level === 'High', held: pick.next.state === 'Alive' || pick.next.state === 'Golden' });
  }
  return picks;
}

/** Groups, test and text from the picked readings. */
export function holdSummary(picks: HoldPick[], seed: string): GoldenHold {
  const groups = { golden: { n: 0, held: 0 }, other: { n: 0, held: 0 }, goldenHigh: { n: 0, held: 0 }, otherHigh: { n: 0, held: 0 } };
  for (const pick of picks) {
    const held = pick.held ? 1 : 0;
    const add = (group: Group) => { group.n++; group.held += held; };
    add(pick.golden ? groups.golden : groups.other);
    if (pick.high) add(pick.golden ? groups.goldenHigh : groups.otherHigh);
  }
  const test = (a: Group, b: Group) => a.n >= m.goldenHold.minGroup && b.n >= m.goldenHold.minGroup
    ? fisherGreater(a.held, a.n - a.held, b.held, b.n - b.held) : null;
  const p = test(groups.golden, groups.other);
  const pHigh = test(groups.goldenHigh, groups.otherHigh);
  const rate = (group: Group) => (group.n ? group.held / group.n : null);

  const text: string[] = [];
  const push = (code: string, slots: Parameters<typeof say>[2]) => { const line = say(code, 'golden_hold', slots, seed); if (line) text.push(line); };
  const tokens = groups.golden.n + groups.other.n;
  if (groups.golden.n < m.goldenHold.minGroup || groups.other.n < m.goldenHold.minGroup) {
    push('COV_GHOLD_THIN', {
      hours: slot.count(m.goldenHold.hours), golden: slot.count(groups.golden.n), other: slot.count(groups.other.n), min: slot.count(m.goldenHold.minGroup),
      g_held: slot.count(groups.golden.held), o_held: slot.count(groups.other.held),
    });
  } else {
    push('GHOLD_RESULT', {
      tokens: slot.count(tokens), hours: slot.count(m.goldenHold.hours),
      g_held: slot.count(groups.golden.held), g_n: slot.count(groups.golden.n), o_held: slot.count(groups.other.held), o_n: slot.count(groups.other.n),
    });
    if (groups.goldenHigh.n >= m.goldenHold.minGroup && groups.otherHigh.n >= m.goldenHold.minGroup) {
      push('GHOLD_COMPARABLE', {
        g_held: slot.count(groups.goldenHigh.held), g_n: slot.count(groups.goldenHigh.n), o_held: slot.count(groups.otherHigh.held), o_n: slot.count(groups.otherHigh.n),
      });
    }
    const judged = pHigh ?? p;
    if (judged != null) push(judged < m.goldenHold.alpha ? 'GHOLD_SUPPORTED' : 'GHOLD_NOT_SUPPORTED', {
      p: slot.text(judged < 0.001 ? '<0.001' : judged.toFixed(3)), alpha: slot.text(String(m.goldenHold.alpha)),
      pair: slot.text(pHigh != null ? 'Exit High' : 'all Alive'),
    });
  }
  return {
    hours: m.goldenHold.hours,
    groups: Object.fromEntries(Object.entries(groups).map(([key, group]) => [key, { ...group, rate: rate(group) }])) as GoldenHold['groups'],
    p, pHigh, text,
  };
}
