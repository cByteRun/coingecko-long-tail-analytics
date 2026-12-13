import { describe, expect, it } from 'vitest';
import type { Metrics } from '../shared/types.ts';
import { check, parameterSlots, say, slot } from '../server/copy/render.ts';
import { constants } from '../server/copy/narratives.ts';
import { markOpen, plain, segments } from '../shared/marks.ts';
import { templates } from '../server/copy/templates.ts';
import { classify } from '../server/lifecycle/classify.ts';

/** Synthetic pool metrics for tests only. */
const metrics = (patch: Partial<Metrics> = {}): Metrics => ({
  priceUsd: 0.01, pricePath: [], priceChange24h: 5, marketCapUsd: 1e6, fdvUsd: 1e6, reserveUsd: 40000,
  volume: { m5: 100, h1: 2000, h6: 12000, h24: 48000 }, trades: { h1: 40, h6: 240, h24: 960 },
  buys24h: 500, sells24h: 460, wallets: { h1: 30, h6: 150, h24: 400 }, buyers24h: 260, sellers24h: 220,
  ...patch,
});

describe('template registry', () => {
  it('has unique code and context pairs', () => {
    const keys = templates.map((template) => `${template.code}/${template.context}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('keeps every number in a slot and avoids forbidden wording', () => {
    for (const template of templates) {
      for (const variant of template.variants) {
        expect(check(variant.text.replace(/\{\{\w+\}\}/g, 'X'), []), `${template.code}/${template.context}: ${variant.text}`).toEqual([]);
      }
    }
  });

  it('carries the mandatory clauses', () => {
    for (const template of templates) {
      for (const { text } of template.variants) {
        if (template.code === 'STATE_ZOMBIE' && template.context === 'state_reason') expect(text).toMatch(/Manipulation not proven/);
        if (template.context === 'autopsy_exit') expect(text).toMatch(/estimate by reserve/i);
      }
    }
  });
});

describe('say', () => {
  it('drops a variant whose slot is missing and returns null when none qualifies', () => {
    expect(say('EV_TURNOVER', 'report_evidence', { volume_usd: slot.usd(1000), turnover: slot.x(null) }, 's')).toBeNull();
  });

  it('chooses the richest variant whose slots are present', () => {
    const slots = { rate_ratio: slot.x(2.5), wallet_share: slot.pct(0.5) };
    expect(say('STATE_REVIVING', 'state_reason', slots, 'a')).not.toMatch(/After|after/);
    expect(say('STATE_REVIVING', 'state_reason', { ...slots, previous_state: slot.text('Dormant') }, 'a')).toMatch(/Dormant/);
  });

  it('is deterministic for a seed', () => {
    const slots = { trades_24h: slot.count(4), min_trades: slot.count(10) };
    expect(say('STATE_UNKNOWN_FEW_TRADES', 'state_reason', slots, 'mint|t')).toBe(say('STATE_UNKNOWN_FEW_TRADES', 'state_reason', slots, 'mint|t'));
  });

  it('never prints empty values', () => {
    const text = say('STATE_ALIVE', 'state_reason', { trades_24h: slot.count(Number.NaN), wallets_24h: slot.count(3), score: slot.count(0), signals_total: slot.count(5) }, 's');
    expect(text).toBeNull();
  });
});

describe('snapshot marks', () => {
  it('marks snapshot values and leaves methodology parameters plain', () => {
    const text = say('STATE_UNKNOWN_FEW_TRADES', 'state_reason', { trades_24h: slot.count(4), min_trades: slot.count(10) }, 's')!;
    const marked = segments(text).filter((part) => part.marked).map((part) => part.text);
    expect(marked).toEqual(['4']);
    expect(plain(text)).not.toContain(markOpen);
  });

  it('treats every methodology constant as a parameter', () => {
    for (const key of Object.keys(constants)) expect(parameterSlots.has(key), key).toBe(true);
  });
});

describe('check', () => {
  it('flags a number that is not a slot value', () => {
    expect(check('Only 7 trades in 24h.', [])).toContain('number not traced to a slot');
    expect(check('Only 7 trades in 24h.', ['7'])).toEqual([]);
  });
});

describe('classify', () => {
  it('writes a traced Zombie reason with the caveat', () => {
    const zombie = classify(metrics({ volume: { m5: 0, h1: 0, h6: 120000, h24: 480000 }, trades: { h1: 0, h6: 2000, h24: 4000 },
      wallets: { h1: 5, h6: 40, h24: 50 }, buyers24h: 45, sellers24h: 45 }), null, null, Date.now(), 'mint|t');
    expect(zombie.state).toBe('Zombie');
    expect(zombie.code).toBe('STATE_ZOMBIE');
    expect(zombie.why).toMatch(/Manipulation not proven/);
    expect(zombie.why).not.toMatch(/undefined|NaN|null|\{\{/);
  });

  it('reports Unknown with the trade count when trades are few', () => {
    const result = classify(metrics({ trades: { h1: 1, h6: 2, h24: 4 } }), null, null, Date.now(), 'mint|t');
    expect(result.code).toBe('STATE_UNKNOWN_FEW_TRADES');
    expect(result.why).toMatch(/\b4\b/);
  });

  describe('volume Declining', () => {
    // Synthetic: 6h rate −60% (h6 4,800 of h24 48,000) on a two-day-old pool; −20% and −40% for the other cases.
    const old = new Date(Date.now() - 48 * 3600000).toISOString();
    const slow = metrics({ volume: { m5: 10, h1: 600, h6: 4800, h24: 48000 } });
    const steady = metrics({ volume: { m5: 100, h1: 1500, h6: 9600, h24: 48000 } });
    const easing = metrics({ volume: { m5: 50, h1: 1200, h6: 7200, h24: 48000 } });

    it('stays Alive on a single slow reading', () => {
      const result = classify(slow, { state: 'Alive', reserveUsd: 40000, metrics: steady }, old, Date.now(), 'mint|t');
      expect(result.code).toBe('STATE_ALIVE');
    });

    it('declines when the previous reading was slow too, and says so', () => {
      const result = classify(slow, { state: 'Alive', reserveUsd: 40000, metrics: slow }, old, Date.now(), 'mint|t');
      expect(result.code).toBe('STATE_DECLINING_VOLUME');
      expect(result.why).toMatch(/−60%.*previous snapshot/);
    });

    it('holds Declining while volume stays well below average, and leaves on recovery', () => {
      const hold = classify(easing, { state: 'Declining', reserveUsd: 40000, metrics: slow }, old, Date.now(), 'mint|t');
      expect(hold.code).toBe('STATE_DECLINING_HOLD');
      expect(hold.why).toMatch(/−40%.*25% below/);
      const recovered = classify(steady, { state: 'Declining', reserveUsd: 40000, metrics: slow }, old, Date.now(), 'mint|t');
      expect(recovered.code).toBe('STATE_ALIVE');
    });
  });
});
