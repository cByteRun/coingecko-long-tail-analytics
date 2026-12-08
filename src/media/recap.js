import { randomUUID } from 'node:crypto';
import { market } from '../market/history.js';
import { saveReport } from '../database.js';
import { infographic } from './infographic.js';

export function createReport(sector, asOf) {
  const snapshot = market(asOf);
  if (!snapshot?.pools.length) return null;
  if (sector && !snapshot.sectors.some((item) => item.name === sector)) return null;
  return saveReport({ id: randomUUID(), ...infographic(snapshot, sector), snapshot });
}
