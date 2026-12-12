/**
 * Replay every case in validation/cases against the current methodology.
 *   node scripts/replay-cases.ts          prints differences
 *   node scripts/replay-cases.ts --write  accepts the current output as expected (after an intended methodology change)
 */
import { writeFileSync } from 'node:fs';
import { caseDir, readCases, replay } from './cases.ts';

const write = process.argv.includes('--write');
let changed = 0;
for (const c of readCases()) {
  const expected = replay(c);
  if (JSON.stringify(c.expected) !== JSON.stringify(expected)) {
    changed++;
    const was = c.expected;
    console.log(`${c.id} ${c.token.symbol}: ${was.methodology} ${was.state}/${was.code} score ${was.score}, exit ${was.exit.level}`
      + ` → ${expected.methodology} ${expected.state}/${expected.code} score ${expected.score}, exit ${expected.exit.level}`);
    if (write) writeFileSync(`${caseDir}/${c.id}-${c.token.symbol.replace(/[^\w-]/g, '').toLowerCase() || c.token.mint.slice(0, 6)}.json`, JSON.stringify({ ...c, expected }, null, 2) + '\n');
  }
}
console.log(changed ? `${changed} case(s) ${write ? 'updated' : 'differ'}.` : 'All cases match.');
