import type { Signal } from '../../shared/types.ts';

type SignalTuple = [Signal['key'], string, number | null, number, boolean, string];
export type StoredSignals = Signal[] | SignalTuple[];

/** Store the original evidence and values in field order, including historical wording and thresholds. */
export function packSignals(signals: Signal[]): SignalTuple[] {
  return signals.map(({ key, label, value, threshold, hit, evidence }) => [key, label, value, threshold, hit, evidence]);
}

export function unpackSignals(signals: StoredSignals): Signal[] {
  return signals.map((item) => {
    if (!Array.isArray(item)) return item;
    const [key, label, value, threshold, hit, evidence] = item;
    return { key, label, value, threshold, hit, evidence };
  });
}
