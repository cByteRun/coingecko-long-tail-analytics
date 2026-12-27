import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import type { State } from '../shared/types.ts';
import { holdPicks, holdSummary, type HoldRow } from '../server/lifecycle/retention.ts';
import { writeStored, replaceFile, manifestPath } from '../server/storage/files.ts';
import { emptyManifest } from '../server/storage/format.ts';
import { Timeline } from '../server/storage/timeline.ts';
import { useTemporaryStore } from './helpers.ts';

/**
 * Golden retention on a screen reads the stored timeline (`goldenPicks`); `holdPicks` reads plain rows. Both must pick the
 * same readings. Synthetic, illustrative readings in a throwaway store, with the edge values of every check.
 */
useTemporaryStore();
const { goldenPicks } = await import('../server/store.ts');

const h = 3600000;
const start = Date.parse('2026-12-01T00:00:00Z');
const edge = m.positionProbeUsd / m.exit.high;
let seed = 7;
const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(values: T[]) => values[Math.floor(random() * values.length)];
const states: State[] = ['Golden', 'Alive', 'Alive', 'Declining', 'Zombie', 'Dormant', 'Unknown'];

const rows: HoldRow[] = [];
for (let token = 0; token < 120; token++) {
  let t = start + Math.floor(random() * 4) * h;
  for (let reading = 0; reading < 8; reading++) {
    rows.push({
      mint: `mint${token}`, t, state: pick(states),
      reserve: pick([null, 0, edge, edge * 0.999, edge * 3, 500]),
    });
    // Later readings at, just inside and just past the horizon and its tolerance.
    t += pick([m.goldenHold.hours * h, m.goldenHold.hours * h - 60000, (m.goldenHold.hours + m.goldenHold.toleranceHours) * h,
      (m.goldenHold.hours + m.goldenHold.toleranceHours) * h + 60000, 3 * h]);
  }
}

const line = new Timeline();
for (const t of [...new Set(rows.map((row) => row.t))].sort((a, b) => a - b)) {
  line.add({ id: line.snapshots.length + 1, at: t, methodology: null, trending: null }, rows.filter((row) => row.t === t).map(({ mint, state, reserve }) => ({ mint, state, reserve })), []);
}
const manifest = emptyManifest();
manifest.files.timeline = await writeStored('timeline', line);
await replaceFile(manifestPath(), JSON.stringify(manifest));

describe('goldenPicks', () => {
  it('picks the same readings from the store as from plain rows, at every horizon', async () => {
    for (const hours of [0, 24, 48, 200]) {
      const until = new Date(start + hours * h);
      const plain = holdSummary(holdPicks(rows.filter((row) => row.t <= until.getTime())), 's');
      const stored = holdSummary(await goldenPicks(until), 's');
      expect(stored).toEqual(plain);
    }
    const all = holdSummary(await goldenPicks(new Date(start + 200 * h)), 's').groups;
    expect([all.golden.n, all.other.n, all.goldenHigh.n, all.otherHigh.n].every((n) => n > 0)).toBe(true);
  });
});
