import { LRUCache } from 'lru-cache';

/**
 * Process-local caches of application reads. Every read is a function of stored data, so the caches are dropped together
 * when collection or a report write changes that data (`invalidateReads`). A read that started before the change is
 * returned to its caller but not kept, so a result computed from the previous data never outlives the change.
 */
let generation = 0;
const caches = new Set<{ clear(): void }>();

export function invalidateReads() {
  generation++;
  for (const cache of caches) cache.clear();
}

/** Cache successful reads and share work already in progress within this server instance. */
export function readCache<T>(max: number, ttl: number) {
  const values = new LRUCache<string, { value: T }>({ max, ttl });
  const pending = new Map<string, { started: number; request: Promise<T> }>();
  caches.add({ clear: () => { values.clear(); pending.clear(); } });
  return (key: string, load: () => Promise<T>): Promise<T> => {
    const hit = values.get(key);
    if (hit) return Promise.resolve(hit.value);
    const existing = pending.get(key);
    if (existing && existing.started === generation) return existing.request;
    if (pending.size >= max) return load();
    const started = generation;
    const entry = {
      started,
      request: load().then((value) => {
        if (started === generation) values.set(key, { value });
        return value;
      }).finally(() => {
        if (pending.get(key) === entry) pending.delete(key);
      }),
    };
    pending.set(key, entry);
    return entry.request;
  };
}
