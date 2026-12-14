import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import type { Metrics, State, Transition } from '../shared/types.ts';
import { lifecycleStory } from '../server/views/story.ts';

/** Token Autopsy Lifecycle Story. Synthetic inputs. */

const metrics = (reserveUsd: number, wallets = 100): Metrics => ({
  priceUsd: 1, pricePath: [], priceChange24h: 0, marketCapUsd: null, fdvUsd: null, reserveUsd,
  volume: { m5: 0, h1: 0, h6: 0, h24: 5000 }, trades: { h1: 0, h6: 0, h24: 200 }, buys24h: 100, sells24h: 100,
  wallets: { h1: 1, h6: 10, h24: wallets }, buyers24h: 50, sellers24h: 50,
});
const at = (hour: number) => new Date(Date.UTC(2026, 11, 13, hour));
const obs = (hour: number, state: State, reserve: number, score = 0) => ({ asOf: at(hour), state, metrics: metrics(reserve), score });
const move = (hour: number, from: State, to: State) => ({ at: at(hour).toISOString(), from, to, reason: '' }) as Transition;

describe('lifecycleStory', () => {
  const history = [obs(0, 'Alive', 100000), obs(1, 'Alive', 90000), obs(2, 'Zombie', 50000, 3), obs(3, 'Zombie', 40000, 3), obs(4, 'Zombie', 20000, 4)];
  const story = lifecycleStory(history, [move(2, 'Alive', 'Zombie')], { metrics: metrics(20000), score: 4, state: 'Zombie', asOf: at(4).toISOString() }, null, 's');

  it('keeps one point per observation and the moves oldest first', () => {
    expect(story.points).toHaveLength(5);
    expect(story.moves).toEqual([{ t: at(2).getTime(), from: 'Alive', to: 'Zombie' }]);
  });
  it('compares the metrics before the move, at it and now', () => {
    expect(story.compare.find((row) => row.label === 'Pool reserve')).toEqual({ label: 'Pool reserve', before: '$90K', at: '$50K', now: '$20K' });
    expect(story.compare.find((row) => row.label === 'Zombie signals')).toMatchObject({ before: '0', at: '3', now: '4' });
  });
  it('holds the reference position fixed without a holder estimate', () => {
    expect(story.position).toEqual({ usd: m.positionProbeUsd, basis: 'reference' });
    expect(story.points[4].positionShare).toBeCloseTo(m.positionProbeUsd / 20000);
  });
  it('counts snapshots and hours since the move and says what the reserve did', () => {
    expect(story.since).toMatchObject({ state: 'Zombie', snapshots: 2, hours: 2 });
    expect(story.text[0]).toMatch(/Zombie.*since.*held through.*2.*later snapshots/);
    expect(story.text[1]).toMatch(/\$50K.*\$20K.*−60%/);
  });
  it('compares around a pinned move when a later move followed it, and counts the run from the later move', () => {
    const later = [...history, obs(5, 'Dormant', 10000, 1), obs(6, 'Dormant', 10000, 1)];
    const moves = [move(5, 'Zombie', 'Dormant'), move(2, 'Alive', 'Zombie')];
    const pinned = lifecycleStory(later, moves, { metrics: metrics(10000), score: 1, state: 'Dormant', asOf: at(6).toISOString() }, null, 's', moves[1]);
    expect(pinned.compare.find((row) => row.label === 'Pool reserve')).toMatchObject({ before: '$90K', at: '$50K', now: '$10K' });
    expect(pinned.since).toMatchObject({ state: 'Dormant', snapshots: 1, hours: 1 });
  });
  it('without a move describes the whole history', () => {
    const quiet = lifecycleStory(history.slice(0, 2), [], { metrics: metrics(90000), score: 0, state: 'Alive', asOf: at(1).toISOString() }, 5000, 's');
    expect(quiet.position.basis).toBe('holder');
    expect(quiet.text[0]).toMatch(/no move between states/);
    expect(quiet.compare.every((row) => row.before === null && row.at === null)).toBe(true);
  });
});
