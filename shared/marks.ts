/**
 * Snapshot values inside generated text. The server wraps every slot value that comes from a snapshot
 * (not a methodology parameter) in two invisible format characters, so a screen can highlight what changes
 * between snapshots. PNG cards, X drafts and text checks use `plain()`.
 */
export const markOpen = '⁣';
export const markClose = '⁤';
const marks = /[⁣⁤]/g;

export const plain = (text: string) => text.replace(marks, '');
export const isMarked = (text: string) => text.includes(markOpen);

/** Text split into plain and marked runs, in order. */
export function segments(text: string): { text: string; marked: boolean }[] {
  const out: { text: string; marked: boolean }[] = [];
  let depth = 0;
  let run = '';
  const push = () => { if (run) out.push({ text: run, marked: depth > 0 }); run = ''; };
  for (const char of text) {
    if (char === markOpen) { push(); depth++; continue; }
    if (char === markClose) { push(); depth = Math.max(0, depth - 1); continue; }
    run += char;
  }
  push();
  return out;
}

/** Removes marks from every string in a JSON-like value. */
export function plainDeep<T>(value: T): T {
  if (typeof value === 'string') return plain(value) as T;
  if (Array.isArray(value)) return value.map(plainDeep) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plainDeep(item)])) as T;
  return value;
}
