import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Mints under validation: frozen cases and hand-labeled rows. The snapshot re-reads them every time,
 * so their seven-day state exists even after they leave the trending and new-pool lists.
 * Missing files mean an empty list, never an error.
 */
export function trackedMints(): Set<string> {
  const root = fileURLToPath(new URL('../validation/', import.meta.url));
  const mints = new Set<string>();
  try {
    for (const file of readdirSync(`${root}cases`).filter((name) => name.endsWith('.json'))) {
      const mint = JSON.parse(readFileSync(`${root}cases/${file}`, 'utf8'))?.token?.mint;
      if (typeof mint === 'string') mints.add(mint);
    }
  } catch { /* no cases */ }
  try {
    const [header, ...rows] = readFileSync(`${root}labels.csv`, 'utf8').trim().split('\n');
    const column = header.split(',').indexOf('mint');
    for (const row of rows) if (row.split(',')[column]) mints.add(row.split(',')[column]);
  } catch { /* no labels */ }
  return mints;
}
