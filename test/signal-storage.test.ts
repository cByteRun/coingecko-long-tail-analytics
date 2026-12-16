import { expect, it } from 'vitest';
import type { Signal } from '../shared/types.ts';
import { packSignals, unpackSignals } from '../server/db/signal-storage.ts';

it('keeps stored signal values, historical labels, thresholds and evidence in both formats', () => {
  const signals: Signal[] = [
    { key: 'turnover', label: 'Past label', value: 2.77, threshold: 2, hit: true, evidence: 'Recorded evidence' },
    { key: 'cycling', label: 'Another label', value: null, threshold: 0.72, hit: false, evidence: 'Missing coverage' },
  ];
  const packed = packSignals(signals);
  expect(unpackSignals(packed)).toEqual(signals);
  expect(unpackSignals(signals)).toEqual(signals);
  expect(JSON.stringify(packed).length).toBeLessThan(JSON.stringify(signals).length);
});
