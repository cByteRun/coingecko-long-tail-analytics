import { LRUCache } from 'lru-cache';
const cache = new LRUCache({ max: 256, ttl: 120000, fetchMethod: (_key, _previous, { context }) => context() });
export const cached = (key, load, ttl = 120000) => cache.fetch(key, { ttl, context: load });
