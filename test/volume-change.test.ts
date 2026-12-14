import { describe, expect, it } from 'vitest';
import { volumeChange24h } from '../server/views/autopsy.ts';

// Synthetic 4h candles, illustrative only.
const now = Date.parse('2026-12-14T00:30:00Z');
const hour = 3600000;
const candle = (hoursAgo: number, v: number) => ({ t: now - hoursAgo * hour, o: 1, h: 1, l: 1, c: 1, v });

describe('Autopsy 24h volume change', () => {
  it('compares the last 24h with the 24h before it', () => {
    const candles = [40, 36, 32, 28, 20, 16, 12, 8, 4, 0].map((ago) => candle(ago, ago >= 24 ? 100 : 50));
    // Prior window: 40, 36, 32, 28 → 400. Last day: 20, 16, 12, 8, 4, 0 → 300.
    expect(volumeChange24h(candles, now).change).toBeCloseTo(-0.25);
    expect(volumeChange24h(candles, now).prior).toBe(400);
  });

  it('does not reach past a gap of missing candles into an older week', () => {
    // Candles a week ago, nothing in the day before, then a burst: no prior 24h volume to compare with.
    const candles = [candle(200, 14), candle(180, 3), candle(30, 0), candle(16, 5653), candle(12, 10910), candle(0, 191)];
    expect(volumeChange24h(candles, now)).toEqual({ change: null, prior: 0 });
  });

  it('returns null without candles', () => {
    expect(volumeChange24h([], now)).toEqual({ change: null, prior: null });
  });
});
