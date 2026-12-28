import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const read = vi.hoisted(() => ({ key: vi.fn(), mode: 'pro' }));
vi.mock('../server/coingecko.ts', async (original) => ({
  ...await original<typeof import('../server/coingecko.ts')>(), cgUncached: read.key, sourceMode: () => read.mode,
}));
const { plannedCredits, quotaHold } = await import('../server/quota.ts');

const account = (used: unknown, included: unknown = 500000) => read.key.mockResolvedValue({ current_total_monthly_calls: used, monthly_call_credit: included });
const middle = new Date('2027-01-16T12:00:00Z'); // Half of a 31-day month: 225,000 of 450,000 planned credits.

describe('CoinGecko quota guard', () => {
  beforeEach(() => { read.mode = 'pro'; read.key.mockReset(); vi.spyOn(console, 'warn').mockImplementation(() => undefined); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('spreads 90% of the credits evenly over the UTC month', () => {
    expect(plannedCredits(500000, new Date('2027-01-01T00:00:00Z'))).toBe(0);
    expect(plannedCredits(500000, middle)).toBe(225000);
    expect(plannedCredits(500000, new Date('2027-01-31T23:59:59.999Z'))).toBeLessThanOrEqual(450000);
    expect(plannedCredits(500000, new Date('2028-02-15T12:00:00Z'))).toBe(225000); // Leap year: 29 days.
  });

  it('holds a snapshot only while the account is ahead of the plan', async () => {
    account(225000);
    expect(await quotaHold(middle)).toBeNull();
    account(225001);
    expect(await quotaHold(middle)).toEqual({ used: 225001, planned: 225000, included: 500000 });
  });

  it('takes the snapshot when the credits are unknown, never reading them as zero', async () => {
    for (const reply of [() => account(null), () => account(400000, null), () => read.key.mockRejectedValue(new Error('down'))]) {
      reply();
      expect(await quotaHold(middle)).toBeNull();
    }
    expect(console.warn).toHaveBeenCalledTimes(3);
  });

  it('does not ask for credits without an Analyst key', async () => {
    read.mode = 'public';
    expect(await quotaHold(middle)).toBeNull();
    expect(read.key).not.toHaveBeenCalled();
  });

  it('keeps every month of ten years within the credits at the dearest snapshot', () => {
    const dearest = 973; // 23 list pages, 30 cohort batches, 80 token infos and 40 Golden reads of 21 requests.
    for (let month = 0; month < 120; month++) {
      const end = Date.UTC(2027, month + 1, 1);
      let used = 0;
      for (let at = Date.UTC(2027, month, 1); at < end; at += 3600000) if (used <= plannedCredits(500000, new Date(at))) used += dearest;
      expect(used).toBeLessThanOrEqual(450000 + dearest);
    }
  });
});
