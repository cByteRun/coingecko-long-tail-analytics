import { methodology as m } from '../../shared/methodology.ts';
import type { LifecycleStory, Metrics, State, Transition } from '../../shared/types.ts';
import { format, say, slot, type Slot } from '../copy/render.ts';

export interface StoryObservation { asOf: Date; state: State; metrics: Metrics; score: number }

const formatted = (value: Slot | null) => (value ? format(value) : null);

/**
 * The token over time for Token Autopsy: every stored observation up to the viewed snapshot, the recorded moves,
 * and the last move's metrics before it, at it and now. See docs/METHODOLOGY.md#the-lifecycle-story.
 */
export function lifecycleStory(history: StoryObservation[], moves: Transition[], now: { metrics: Metrics; score: number; state: State; asOf: string | null },
  positionUsd: number | null, seed: string): LifecycleStory {
  const position = positionUsd != null && positionUsd > 0 ? { usd: positionUsd, basis: 'holder' as const } : { usd: m.positionProbeUsd, basis: 'reference' as const };
  const share = (reserve: number | null) => (reserve != null && reserve > 0 ? position.usd / reserve : null);
  const points = history.map((row) => ({
    t: row.asOf.getTime(), state: row.state, reserve: row.metrics.reserveUsd, volume24h: row.metrics.volume.h24,
    wallets24h: row.metrics.wallets.h24, trades24h: row.metrics.trades.h24, score: row.score, positionShare: share(row.metrics.reserveUsd),
  }));
  const last = moves[0] ?? null;
  const lastAt = last ? Date.parse(last.at) : null;
  const atIndex = lastAt == null ? -1 : history.findIndex((row) => row.asOf.getTime() === lastAt);
  const at = atIndex >= 0 ? history[atIndex] : null;
  const before = atIndex > 0 ? history[atIndex - 1] : null;
  const rows: [string, (x: Metrics, score: number) => Slot | null][] = [
    ['Pool reserve', (x) => slot.usd(x.reserveUsd)],
    ['Volume 24h', (x) => slot.usd(x.volume.h24)],
    ['Trades 24h', (x) => slot.count(x.trades.h24)],
    ['Wallets 24h', (x) => slot.count(x.wallets.h24)],
    ['Zombie signals', (_, score) => slot.count(score)],
    ['Position / reserve', (x) => slot.pct(share(x.reserveUsd))],
  ];
  const compare = rows.map(([label, read]) => ({
    label, before: before ? formatted(read(before.metrics, before.score)) : null,
    at: at ? formatted(read(at.metrics, at.score)) : null, now: formatted(read(now.metrics, now.score)) ?? '—',
  }));

  const nowTime = now.asOf ? Date.parse(now.asOf) : history.at(-1)?.asOf.getTime() ?? null;
  const start = at ?? history[0] ?? null;
  const since = start && nowTime != null ? {
    at: start.asOf.toISOString(), state: now.state,
    snapshots: history.filter((row) => row.asOf.getTime() > start.asOf.getTime()).length,
    hours: Math.round((nowTime - start.asOf.getTime()) / 360000) / 10,
  } : null;
  const text: string[] = [];
  if (since) {
    const slots = { state: slot.text(since.state), at: slot.time(since.at), snapshots: slot.count(since.snapshots), hours: slot.num(since.hours), total: slot.count(history.length) };
    const code = !last || !at ? 'STORY_NO_MOVE' : since.snapshots ? 'STORY_SINCE' : 'STORY_SINCE_NEW';
    const line = say(code, 'autopsy_story', slots, seed);
    if (line) text.push(line);
    const from = start.metrics.reserveUsd;
    const to = now.metrics.reserveUsd;
    if (since.snapshots && from && to != null) {
      const reserve = say('STORY_RESERVE', 'autopsy_story', {
        reserve_at: slot.usd(from), reserve_now: slot.usd(to), reserve_change: slot.change(to / from - 1), at: slot.time(since.at),
      }, seed);
      if (reserve) text.push(reserve);
    }
  }
  return {
    points, moves: [...moves].reverse().map((move) => ({ t: Date.parse(move.at), from: move.from, to: move.to })),
    position, compare, since, text,
  };
}
