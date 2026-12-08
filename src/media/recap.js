import { randomUUID } from 'node:crypto';
import { market } from '../market/history.js';
import { saveReport } from '../database.js';
import { infographic } from './infographic.js';

export function createReport(sector) {
  const snapshot = market();
  if (!snapshot?.pools.length) return null;
  return saveReport({ id: randomUUID(), ...infographic(snapshot, sector), snapshot });
}
