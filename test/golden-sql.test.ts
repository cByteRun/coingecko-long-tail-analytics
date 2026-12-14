import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import type { State } from '../shared/types.ts';
import { holdPicks, holdSummary, type HoldRow } from '../server/lifecycle/retention.ts';

/**
 * Golden retention runs in SQL on the server (`goldenPicks`) and in JS here (`holdPicks`). Both must pick the same
 * readings. Synthetic, illustrative readings on a throwaway embedded database, with the edge values of every check.
 */
const directory = mkdtempSync(join(tmpdir(), 'golden-sql-'));
process.env.PGLITE_DIR = directory;
delete process.env.DATABASE_URL;
const { db } = await import('../server/db/client.ts');
const { goldenPicks } = await import('../server/store.ts');
const { tokenStates } = await import('../server/db/schema.ts');

const h = 3600000;
const start = Date.parse('2026-12-01T00:00:00Z');
const edge = m.positionProbeUsd / m.exit.high;
let seed = 7;
const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(values: T[]) => values[Math.floor(random() * values.length)];
const states: State[] = ['Alive', 'Alive', 'Alive', 'Declining', 'Zombie', 'Dormant', 'Unknown'];

const rows: HoldRow[] = [];
for (let token = 0; token < 120; token++) {
  let t = start + Math.floor(random() * 4) * h;
  for (let reading = 0; reading < 8; reading++) {
    rows.push({
      mint: `mint${token}`, t, state: pick(states), score: pick([0, 0, 1, 3]),
      reserve: pick([null, 0, edge, edge * 0.999, edge * 3, 500]),
      wallets24: pick([null, m.watch.goldenWallets, m.watch.goldenWallets - 1, 5000]),
      buyers: pick([null, 0, 10, 20]), sellers: pick([null, 10, 20]),
    });
    // Later readings at, just inside and just past the horizon and its tolerance.
    t += pick([m.goldenHold.hours * h, m.goldenHold.hours * h - 60000, (m.goldenHold.hours + m.goldenHold.toleranceHours) * h,
      (m.goldenHold.hours + m.goldenHold.toleranceHours) * h + 60000, 3 * h]);
  }
}

beforeAll(async () => {
  const database = await db();
  for (let index = 0; index < rows.length; index += 200) {
    await database.insert(tokenStates).values(rows.slice(index, index + 200).map((row) => ({
      snapshotId: 1, mint: row.mint, asOf: new Date(row.t), state: row.state, score: row.score, signals: [], why: '',
      metrics: { reserveUsd: row.reserve, wallets: { h1: null, h6: null, h24: row.wallets24 }, buyers24h: row.buyers, sellers24h: row.sellers } as never,
    })));
  }
});
afterAll(() => rmSync(directory, { recursive: true, force: true }));

describe('goldenPicks', () => {
  it('picks the same readings in SQL as the JS rule, at every horizon', async () => {
    for (const hours of [0, 24, 48, 200]) {
      const until = new Date(start + hours * h);
      const js = holdSummary(holdPicks(rows.filter((row) => row.t <= until.getTime())), 's');
      const sql = holdSummary(await goldenPicks(until), 's');
      expect(sql).toEqual(js);
    }
    const all = holdSummary(await goldenPicks(new Date(start + 200 * h)), 's').groups;
    expect([all.golden.n, all.other.n, all.goldenHigh.n, all.otherHigh.n].every((n) => n > 0)).toBe(true);
  });
});
