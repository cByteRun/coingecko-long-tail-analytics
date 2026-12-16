import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import { controlsDir, readExpected, scoreControl } from '../server/controls.ts';

/**
 * Controls C1, docs/VALIDATION_OBSERVATIONS.md#controls. Expectations were written and hashed before any control was scored; every
 * recorded CoinGecko response replays here without a network against the verdicts stored for the current methodology version;
 * a version that moves a verdict needs `--replay --write` and a ledger line. Results of older versions stay as they were.
 */

const expected = readExpected();
const recordings = readdirSync(`${controlsDir}recordings`).filter((name) => name.endsWith('.json')).sort();

describe('controls C1', () => {
  it('expected.json still matches the hash written with it', () => {
    const hash = readFileSync(`${controlsDir}expected.sha256`, 'utf8').split(/\s+/)[0];
    expect(createHash('sha256').update(readFileSync(`${controlsDir}expected.json`)).digest('hex')).toBe(hash);
  });

  it('expectations predate the first recording', () => {
    for (const name of recordings) {
      const { recordedAt } = JSON.parse(readFileSync(`${controlsDir}recordings/${name}`, 'utf8'));
      expect(Date.parse(expected.writtenAt)).toBeLessThan(Date.parse(recordedAt));
    }
  });

  it.each(recordings)('%s replays to its stored verdicts', (name) => {
    const recording = JSON.parse(readFileSync(`${controlsDir}recordings/${name}`, 'utf8'));
    const stored = JSON.parse(readFileSync(`${controlsDir}results/${name.replace('.json', `-${m.version}.json`)}`, 'utf8'));
    expect(stored.methodology).toBe(m.version);
    const results = expected.controls.map((control) => scoreControl(control, recording.responses[control.mint], expected.expect, Date.parse(recording.recordedAt)));
    expect(results.map(({ symbol, state, probeExit, pass }) => ({ symbol, state, probeExit, pass })))
      .toEqual(stored.results.map(({ symbol, state, probeExit, pass }: Record<string, unknown>) => ({ symbol, state, probeExit, pass })));
    expect(results.filter((result) => result.pass).length).toBe(stored.passed);
  });

  it('no control is ever classified Zombie or Dormant', () => {
    for (const name of readdirSync(`${controlsDir}results`).filter((file) => file.endsWith('.json'))) {
      const stored = JSON.parse(readFileSync(`${controlsDir}results/${name}`, 'utf8'));
      expect(stored.results.filter((r: { state: string }) => r.state === 'Zombie' || r.state === 'Dormant')).toEqual([]);
    }
  });
});
