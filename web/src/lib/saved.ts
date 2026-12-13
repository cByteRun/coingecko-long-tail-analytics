import { useMemo, useSyncExternalStore } from 'react';

const changed = 'token-pulse-storage';

function subscribe(update: () => void) {
  window.addEventListener(changed, update);
  window.addEventListener('storage', update);
  return () => {
    window.removeEventListener(changed, update);
    window.removeEventListener('storage', update);
  };
}

function read(key: string) {
  try { return localStorage.getItem(key) ?? '[]'; } catch { return '[]'; }
}

function parse<T>(raw: string): T[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

function useList<T>(key: string) {
  const raw = useSyncExternalStore(subscribe, () => read(key), () => '[]');
  return useMemo(() => parse<T>(raw), [raw]);
}

function write<T>(key: string, update: (items: T[]) => T[]) {
  try { localStorage.setItem(key, JSON.stringify(update(parse<T>(read(key))))); } catch { return false; }
  window.dispatchEvent(new Event(changed));
  return true;
}

const watchKey = 'token-pulse-watchlist';
export const useWatchlist = () => useList<string>(watchKey);
export const toggleWatch = (mint: string) => write<string>(watchKey, (items) => items.includes(mint) ? items.filter((item) => item !== mint) : [...items, mint]);

export interface SavedDraft {
  id: string;
  title: string;
  text: string;
  png: string;
  filename: string;
  path: string;
  savedAt: string;
}

const draftsKey = 'token-pulse-saved-drafts';
export const useSavedDrafts = () => useList<SavedDraft>(draftsKey);
export const saveDraft = (draft: SavedDraft) => write<SavedDraft>(draftsKey, (items) => [draft, ...items.filter((item) => item.id !== draft.id)]);
export const removeDraft = (id: string) => write<SavedDraft>(draftsKey, (items) => items.filter((item) => item.id !== id));

const visitKey = 'token-pulse-last-visit';
/** Snapshot time the reader last saw on Market Pulse. Stays in this browser. */
export function readLastVisit() {
  try { return localStorage.getItem(visitKey) ?? undefined; } catch { return undefined; }
}
export function writeLastVisit(asOf: string) {
  try { localStorage.setItem(visitKey, asOf); } catch { /* the brief falls back to the last 24h */ }
}

const feedReadKey = 'token-pulse-feed-read';
/** The newest snapshot the reader saw on Lifecycle Feed. Stays in this browser; sent only to ask what is new since. */
export function readFeedRead() {
  try { return localStorage.getItem(feedReadKey) ?? undefined; } catch { return undefined; }
}
export function writeFeedRead(asOf: string) {
  try { localStorage.setItem(feedReadKey, asOf); } catch { /* the feed then shows the full window only */ }
}
