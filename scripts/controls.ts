/**
 * Controls C1: score the pre-registered deep markets in validation/controls/expected.json.
 *
 *   node --env-file-if-exists=.env scripts/controls.ts            record today's responses, then score them
 *   node scripts/controls.ts --replay <recording.json> [--write]   score a stored recording without a network; --write stores
 *                                                                  the verdicts for the current version beside the older ones
 *
 * A recording keeps the raw `tokens/{mint}/pools` responses; the result file keeps the verdicts. `test/controls.test.ts`
 * replays every recording and fails when a methodology change moves a verdict.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { methodology } from '../shared/methodology.ts';
import { cg, solana } from '../server/coingecko.ts';
import { controlsDir, readExpected, scoreControl } from '../server/controls.ts';

const expectedHash = readFileSync(`${controlsDir}expected.sha256`, 'utf8').split(/\s+/)[0];
const actualHash = createHash('sha256').update(readFileSync(`${controlsDir}expected.json`)).digest('hex');
if (expectedHash !== actualHash) throw new Error('expected.json no longer matches the hash written with it.');
const expected = readExpected();

const replay = process.argv.indexOf('--replay') > 0 ? process.argv[process.argv.indexOf('--replay') + 1] : null;
let recording: { recordedAt: string; responses: Record<string, unknown> };
if (replay) recording = JSON.parse(readFileSync(replay, 'utf8'));
else {
  const responses: Record<string, unknown> = {};
  for (const control of expected.controls) {
    responses[control.mint] = await cg(`${solana}/tokens/${control.mint}/pools`, { include: 'base_token,dex', page: 1 }, 60000);
  }
  recording = { recordedAt: new Date().toISOString(), responses };
  mkdirSync(`${controlsDir}recordings`, { recursive: true });
  writeFileSync(`${controlsDir}recordings/${recording.recordedAt.slice(0, 16).replace(':', '')}Z.json`, JSON.stringify(recording) + '\n');
}

const at = Date.parse(recording.recordedAt);
const results = expected.controls.map((control) => scoreControl(control, recording.responses[control.mint], expected.expect, at));
const passed = results.filter((result) => result.pass).length;
if (!replay || process.argv.includes('--write')) {
  mkdirSync(`${controlsDir}results`, { recursive: true });
  writeFileSync(`${controlsDir}results/${recording.recordedAt.slice(0, 16).replace(':', '')}Z-${methodology.version}.json`,
    JSON.stringify({ recordedAt: recording.recordedAt, methodology: methodology.version, rules: expected.rules, passed, total: results.length, results }, null, 2) + '\n');
}
console.log(`Controls ${expected.rules}, ${methodology.version}, read ${recording.recordedAt}: ${passed} of ${results.length} pass.\n`);
console.log('| Control | State | Signals | $1K Exit | Reserve | Verdict |\n| --- | --- | ---: | --- | ---: | --- |');
for (const r of results) console.log(`| ${r.symbol} | ${r.state} | ${r.score} | ${r.probeExit} | ${r.reserveUsd == null ? '—' : '$' + Math.round(r.reserveUsd).toLocaleString('en-US')} | ${r.pass ? 'pass' : 'miss: ' + r.misses.join(', ')} |`);
process.exit(0);
