import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { methodology } from '../shared/methodology.ts';

/**
 * The concept, the validation record and the calculation map describe the running code: documented parameters carry
 * the value the code uses, the current version is recorded, and every calculation names tests that exist.
 */

const read = (path: string) => readFileSync(path, 'utf8');
const conceptDoc = read('docs/CONCEPT.md');
const validationDoc = read('validation/README.md');

/** Rows of the first Markdown table after a heading, as arrays of trimmed cells. */
function table(doc: string, heading: string) {
  const start = doc.indexOf(`\n${heading}\n`);
  if (start < 0) throw new Error(`No heading ${heading}`);
  const lines = doc.slice(start + heading.length + 2).split('\n');
  const first = lines.findIndex((line) => line.startsWith('|'));
  const rows: string[][] = [];
  for (const line of lines.slice(first)) {
    if (!line.startsWith('|')) break;
    rows.push(line.slice(1, -1).split(' | ').map((cell) => cell.trim()));
  }
  return rows.slice(2);
}
const codes = (cell: string) => [...cell.matchAll(/`([^`]+)`/g)].map((match) => match[1]);

/** Every leaf of `methodology` as a dotted key, for example `signals.turnover`. */
function leaves(value: object, prefix = ''): [string, unknown][] {
  return Object.entries(value).flatMap(([key, item]) => (
    item && typeof item === 'object' && !Array.isArray(item) && !(item instanceof RegExp)
      ? leaves(item, `${prefix}${key}.`) : [[`${prefix}${key}`, item] as [string, unknown]]));
}

describe('Parameters table', () => {
  const rows = table(conceptDoc, '## Parameters');
  const values = new Map(leaves(methodology));

  it('documents no parameter the code does not have', () => {
    const keys = rows.flatMap(([, keyCell]) => codes(keyCell));
    expect(keys.length).toBeGreaterThan(50);
    expect(keys.filter((key) => !values.has(key))).toEqual([]);
  });

  it('prints the value the code uses, in the order of the keys', () => {
    for (const [, keyCell, valueCell] of rows) {
      const shown = [...valueCell.replace(/(\d),(\d)/g, '$1$2').matchAll(/(\d+(?:\.\d+)?)(%?)/g)]
        .map(([, number, percent]) => (percent ? Number(number) / 100 : Number(number)));
      const keys = codes(keyCell);
      // "3 of 5" and "0.5×" print the stored number; percentages are stored as shares.
      expect(shown.length, keyCell).toBe(keys.length);
      keys.forEach((key, index) => expect(shown[index], `${key}: ${valueCell}`).toBeCloseTo(values.get(key) as number, 9));
    }
  });

  it('every Zombie signal has a row with its cutoff', () => {
    const signals = table(conceptDoc, '### Zombie Detector');
    expect(signals.length).toBe(methodology.signalCount);
    for (const [key, value] of Object.entries(methodology.signals)) {
      const cell = signals.find((cells) => cells[2].includes(`signals.${key}`))?.[2];
      expect(cell, key).toBeDefined();
      const [, number, percent] = /: (\d+(?:\.\d+)?)(%?)$/.exec(cell!)!;
      expect(percent ? Number(number) / 100 : Number(number), key).toBeCloseTo(value, 9);
    }
  });
});

describe('Methodology version', () => {
  it('the concept names the current version and has a history line for it', () => {
    expect(conceptDoc).toContain(`The current version is \`${methodology.version}\``);
    expect(table(conceptDoc, '## Version history').some((row) => row[1] === methodology.version)).toBe(true);
  });

  it('Version history lists versions oldest first', () => {
    const order = table(conceptDoc, '## Version history').map((row) => {
      const [major, minor = -1] = row[1].split(' ')[0].slice(1).split('.').map(Number);
      return major * 1000 + minor;
    });
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('the Scoreboard has a row for the current version', () => {
    expect(table(validationDoc, '### Scoreboard').some((row) => row[0] === methodology.version)).toBe(true);
  });
});

describe('Validation record', () => {
  it('labels.csv has exactly the documented columns', () => {
    const header = read('validation/labels.csv').split('\n')[0].trim().split(',');
    const documented = table(validationDoc, '### labels.csv columns').flatMap(([cell]) => codes(cell));
    expect(new Set(header)).toEqual(new Set(documented));
  });

  it('the hand-label count matches labels.csv', () => {
    const rows = read('validation/labels.csv').trim().split('\n').slice(1).filter(Boolean).length;
    expect(validationDoc).toContain(` ${rows} hand labels`);
    expect(conceptDoc).toContain(` ${rows} hand labels`);
  });
});

describe('Calculation map', () => {
  type Link = { label: string; path: string };
  const map = JSON.parse(read('validation/calculations.json')) as {
    id: string; invariant: string; priority: string; implementation: Link[]; files: Link[]; checks: Link[];
  }[];

  it('pins four or five distinct executable business invariants for every calculation', () => {
    expect(map.length).toBeGreaterThan(0);
    expect(new Set(map.map(({ id }) => id)).size).toBe(map.length);
    for (const { id, invariant, priority, checks } of map) {
      expect(invariant, id).toBeTruthy();
      expect(priority, id).toMatch(/^P[01]$/);
      expect(checks.length, id).toBeGreaterThanOrEqual(4);
      expect(checks.length, id).toBeLessThanOrEqual(5);
      expect(new Set(checks.map(({ label }) => label)).size, id).toBe(checks.length);
      for (const { label, path } of checks) expect(read(path), `${id} ${label}`).toContain(`it('${label}',`);
    }
  });

  it('links to existing files', () => {
    const paths = map.flatMap((row) => [...row.implementation, ...row.files, ...row.checks]).map(({ path }) => path.split('#')[0]);
    expect(paths.filter((path) => !existsSync(path))).toEqual([]);
  });
});
