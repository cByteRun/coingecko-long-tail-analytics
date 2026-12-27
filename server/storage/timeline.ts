import { states } from '../../shared/methodology.ts';
import type { State } from '../../shared/types.ts';

/**
 * The timeline: state and pool reserve of every token in every snapshot of the last `history.days`, and every move.
 * It keeps what the lifecycle counts read (outcomes, retention, confirmation, time in a state) also after a snapshot is
 * thinned, in one small file. Readings and moves point at a snapshot by its position in `snapshots`.
 */
export interface TimelineSnapshot {
  id: number; at: number; methodology: string | null;
  /** Sums over the trending tokens of the snapshot; null when it had none. */
  trending: { reserve: number; volume: number } | null;
}
export interface TokenLine {
  /** Position of each reading, its state and its reserve in USD, oldest first. */
  at: number[]; state: number[]; reserve: (number | null)[];
  /** Position, earlier state and later state of each move, oldest first. */
  moves: [number, number, number][];
}
export interface TimelineMove { mint: string; at: number; from: State; to: State }

export const stateList: readonly State[] = ['Golden', 'Alive', 'Declining', 'Zombie', 'Dormant', 'Reviving', 'Unknown'];
if (states.some((state) => !stateList.includes(state))) throw new Error('A lifecycle state is missing from the timeline.');
const code = new Map(stateList.map((state, index) => [state, index]));

const cents = (value: number | null | undefined) => (value == null ? null : Math.abs(value) < 1 ? value : Math.round(value * 100) / 100);

export class Timeline {
  snapshots: TimelineSnapshot[] = [];
  tokens = new Map<string, TokenLine>();
  private ordered: TimelineMove[] | null = null;

  static read(value: { snapshots: TimelineSnapshot[]; tokens: Record<string, [number[], number[], (number | null)[], [number, number, number][]]> }) {
    const line = new Timeline();
    line.snapshots = value.snapshots;
    for (const [mint, [at, state, reserve, moves]] of Object.entries(value.tokens)) line.tokens.set(mint, { at, state, reserve, moves });
    return line;
  }
  toJSON() {
    return { snapshots: this.snapshots, tokens: Object.fromEntries([...this.tokens].map(([mint, t]) => [mint, [t.at, t.state, t.reserve, t.moves]])) };
  }
  copy() {
    const line = new Timeline();
    line.snapshots = [...this.snapshots];
    for (const [mint, t] of this.tokens) line.tokens.set(mint, { at: [...t.at], state: [...t.state], reserve: [...t.reserve], moves: [...t.moves] });
    return line;
  }

  /** Append a snapshot. Snapshots arrive in time order, so positions stay sorted. */
  add(snapshot: TimelineSnapshot, rows: { mint: string; state: State; reserve: number | null }[], moves: { mint: string; from: State; to: State }[]) {
    if (this.snapshots.length && this.snapshots.at(-1)!.at >= snapshot.at) throw new Error('A snapshot must be newer than the last stored one.');
    const position = this.snapshots.push(snapshot) - 1;
    for (const row of rows) {
      let line = this.tokens.get(row.mint);
      if (!line) this.tokens.set(row.mint, line = { at: [], state: [], reserve: [], moves: [] });
      line.at.push(position);
      line.state.push(code.get(row.state)!);
      line.reserve.push(cents(row.reserve));
    }
    for (const move of moves) this.tokens.get(move.mint)!.moves.push([position, code.get(move.from)!, code.get(move.to)!]);
    this.ordered = null;
  }

  /** Drop snapshots before `oldest`. A token without a reading left is dropped too; its mint is returned. */
  prune(oldest: number): string[] {
    const cut = this.snapshots.findIndex((snapshot) => snapshot.at >= oldest);
    if (cut <= 0) return [];
    this.snapshots = this.snapshots.slice(cut);
    const gone: string[] = [];
    for (const [mint, line] of this.tokens) {
      const from = line.at.findIndex((position) => position >= cut);
      if (from < 0) { this.tokens.delete(mint); gone.push(mint); continue; }
      line.at = line.at.slice(from).map((position) => position - cut);
      line.state = line.state.slice(from);
      line.reserve = line.reserve.slice(from);
      line.moves = line.moves.filter(([position]) => position >= cut).map(([position, a, b]) => [position - cut, a, b]);
    }
    this.ordered = null;
    return gone;
  }

  /** Every move, oldest first. */
  moves(): TimelineMove[] {
    if (!this.ordered) {
      this.ordered = [];
      for (const [mint, line] of this.tokens) for (const move of line.moves) this.ordered.push(this.move(mint, move));
      this.ordered.sort((a, b) => a.at - b.at);
    }
    return this.ordered;
  }
  /** The token's last move up to `until`. */
  lastMove(mint: string, until = Infinity): TimelineMove | null {
    const moves = this.tokens.get(mint)?.moves ?? [];
    for (let index = moves.length - 1; index >= 0; index--) {
      if (this.snapshots[moves[index][0]].at <= until) return this.move(mint, moves[index]);
    }
    return null;
  }
  private move(mint: string, [position, from, to]: [number, number, number]): TimelineMove {
    return { mint, at: this.snapshots[position].at, from: stateList[from], to: stateList[to] };
  }

  /** Readings of a token up to `until`, oldest first. */
  readings(mint: string, until = Infinity): { t: number; state: State; reserve: number | null }[] {
    const line = this.tokens.get(mint);
    if (!line) return [];
    const list = [];
    for (let index = 0; index < line.at.length; index++) {
      const t = this.snapshots[line.at[index]].at;
      if (t > until) break;
      list.push({ t, state: stateList[line.state[index]], reserve: line.reserve[index] });
    }
    return list;
  }
  /** The token's first reading after `after`, up to `until`. */
  next(mint: string, after: number, until: number): { t: number; state: State } | null {
    const line = this.tokens.get(mint);
    if (!line) return null;
    let low = 0;
    let high = line.at.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (this.snapshots[line.at[middle]].at > after) high = middle; else low = middle + 1;
    }
    if (low === line.at.length) return null;
    const t = this.snapshots[line.at[low]].at;
    return t <= until ? { t, state: stateList[line.state[low]] } : null;
  }
}
