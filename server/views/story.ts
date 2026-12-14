import { methodology as m } from '../../shared/methodology.ts';
import type { LifecycleStory, Metrics, State, Transition } from '../../shared/types.ts';
import { format, say, slot, type Slot } from '../copy/render.ts';

export interface StoryObservation { asOf: Date; state: State; metrics: Metrics; score: number; code?: string | null }

/** The compare row that carries the rule recorded at the move: the metric that made the state. */
const ruleRow: Record<string, string> = {
  STATE_DECLINING_RESERVE: 'Pool reserve', STATE_UNKNOWN_THIN_RESERVE: 'Pool reserve',
  STATE_DECLINING_VOLUME: 'Volume rate, 6h ÷ 24h', STATE_DECLINING_HOLD: 'Volume rate, 6h ÷ 24h', STATE_ALIVE: 'Volume rate, 6h ÷ 24h', STATE_GOLDEN: 'Large entries held', STATE_ALIVE_GOLDEN_SETUP: 'Golden checks', STATE_ALIVE_GOLDEN_LOST: 'Large entries held', STATE_REVIVING: 'Volume rate, 6h ÷ 24h',
  STATE_ZOMBIE: 'Zombie signals', STATE_DORMANT: 'Trades 24h', STATE_UNKNOWN_FEW_TRADES: 'Trades 24h',
};

const formatted = (value: Slot | null) => (value ? format(value) : null);

/**
 * The token over time for Token Autopsy: every stored observation up to the viewed snapshot, the recorded moves,
 * and the last move's metrics before it, at it and now. See docs/METHODOLOGY.md#the-lifecycle-story.
 */
export function lifecycleStory(history: StoryObservation[], moves: Transition[], now: { metrics: Metrics; score: number; state: State; asOf: string | null },
  positionUsd: number | null, seed: string, focus?: Transition | null): LifecycleStory {
  const position = positionUsd != null && positionUsd > 0 ? { usd: positionUsd, basis: 'holder' as const } : { usd: m.positionProbeUsd, basis: 'reference' as const };
  const share = (reserve: number | null) => (reserve != null && reserve > 0 ? position.usd / reserve : null);
  const points = history.map((row) => ({
    t: row.asOf.getTime(), state: row.state, reserve: row.metrics.reserveUsd, volume24h: row.metrics.volume.h24,
    wallets24h: row.metrics.wallets.h24, trades24h: row.metrics.trades.h24, score: row.score, positionShare: share(row.metrics.reserveUsd),
  }));
  // Before / At move compare the move in focus (a pinned finding, else the last move); the run since counts from the last move.
  const indexOf = (move: Transition | null) => (move ? history.findIndex((row) => row.asOf.getTime() === Date.parse(move.at)) : -1);
  const last = moves[0] ?? null;
  const shown = focus === undefined ? last : focus;
  const atIndex = indexOf(shown);
  const at = atIndex >= 0 ? history[atIndex] : null;
  const before = atIndex > 0 ? history[atIndex - 1] : null;
  const runIndex = indexOf(last);
  const run = runIndex >= 0 ? history[runIndex] : null;
  const rows: [string, (x: Metrics, score: number) => Slot | null][] = [
    ['Pool reserve', (x) => slot.usd(x.reserveUsd)],
    ['Volume 24h', (x) => slot.usd(x.volume.h24)],
    ['Trades 24h', (x) => slot.count(x.trades.h24)],
    ['Wallets 24h', (x) => slot.count(x.wallets.h24)],
    ['Volume rate, 6h ÷ 24h', (x) => slot.x(x.volume.h6 != null && x.volume.h24 ? (x.volume.h6 / 6) / (x.volume.h24 / 24) : null)],
    ['Zombie signals', (_, score) => slot.count(score)],
    ['Position / reserve', (x) => slot.pct(share(x.reserveUsd))],
  ];
  const rule = at?.code ? ruleRow[at.code] : undefined;
  // The reserve rule compares with the highest stored reserve of the window before the move, so that base is shown.
  const high = at && at.code === 'STATE_DECLINING_RESERVE'
    ? history.filter((row) => row.asOf < at.asOf && row.asOf.getTime() >= at.asOf.getTime() - m.reserveWindowHours * 3600000)
      .reduce<number | null>((top, row) => Math.max(top ?? 0, row.metrics.reserveUsd ?? 0) || top, null)
    : null;
  const compare = rows.map(([label, read]) => ({
    label, before: before ? formatted(read(before.metrics, before.score)) : null,
    at: at ? formatted(read(at.metrics, at.score)) : null, now: formatted(read(now.metrics, now.score)) ?? '—',
    ...(label === rule ? { rule: true, ...(high ? { base: { label: `${m.reserveWindowHours}h high`, value: formatted(slot.usd(high))!, change: formatted(slot.change(at!.metrics.reserveUsd != null ? at!.metrics.reserveUsd / high - 1 : null)) } } : {}) } : {}),
  })).sort((a, b) => Number(!!b.rule) - Number(!!a.rule));

  const nowTime = now.asOf ? Date.parse(now.asOf) : history.at(-1)?.asOf.getTime() ?? null;
  const start = run ?? history[0] ?? null;
  const since = start && nowTime != null ? {
    at: start.asOf.toISOString(), state: now.state,
    snapshots: history.filter((row) => row.asOf.getTime() > start.asOf.getTime()).length,
    hours: Math.round((nowTime - start.asOf.getTime()) / 360000) / 10,
  } : null;
  const text: string[] = [];
  if (since) {
    const slots = { state: slot.text(since.state), at: slot.time(since.at), snapshots: slot.count(since.snapshots), hours: slot.num(since.hours), total: slot.count(history.length) };
    const code = !last || !run ? 'STORY_NO_MOVE' : since.snapshots ? 'STORY_SINCE' : 'STORY_SINCE_NEW';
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
