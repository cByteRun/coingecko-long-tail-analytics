import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { exitLevel } from '../server/exit.ts';

const cells = (line: string) => line.trim().slice(1, -1).split(/(?<!\\)\|/).map((cell) => cell.trim());
const links = (text: string) => [...text.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)].map(([, label, path]) => ({
  label, path: path.startsWith('../') ? path.slice(3) : `docs/${path}`,
}));
const plain = (text: string) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*|`/g, '').replace(/\\\|/g, '|');
const spec = new Map();
let group = '';
for (const line of readFileSync('docs/MATH_SPEC.md', 'utf8').split('\n')) {
  if (line.startsWith('## ')) group = line.slice(3);
  const id = line.match(/^\| <a id="([^"]+)/)?.[1].toUpperCase();
  if (!id) continue;
  const [input, formula, interpretation, question, destination, ui, backend] = cells(line);
  const [, title, source] = input.match(/<\/a> \*\*[^·]+ · (.+?)\.\*\* (.+)/) ?? [];
  if (!title || !source || !backend) throw new Error(`Cannot parse spec row ${id}`);
  spec.set(id, {
    id, group, title, source: plain(source), formula: plain(formula), interpretation: plain(interpretation),
    question: plain(question), destination: plain(destination), implementation: [...links(ui), ...links(backend)],
  });
}

const directory = mkdtempSync(join(tmpdir(), 'token-pulse-evidence-'));
try {
  const reportPath = join(directory, 'vitest.json');
  const run = spawnSync('pnpm', ['test', '--reporter=json', `--outputFile=${reportPath}`], { stdio: 'inherit' });
  if (run.status !== 0) throw new Error('Run the complete suite successfully before exporting evidence.');
  const report = JSON.parse(readFileSync(reportPath, 'utf8')) as {
    numTotalTests: number; numPassedTests: number; numPendingTests: number;
    testResults: { name: string; assertionResults: { title: string; fullName: string; status: string }[] }[];
  };
  const files = new Map(report.testResults.map(({ name, assertionResults }) => [
    `test/${basename(name)}`, assertionResults.map(({ fullName, status }) => ({ name: fullName, status })),
  ]));
  const validation = new Map();
  const invariants = new Map();
  for (const line of readFileSync('docs/MATH_SPEC_VALIDATION.md', 'utf8').split('\n')) {
    const id = line.match(/^\| (?:\[)?([A-Z]+-\d+)/)?.[1];
    if (!id) continue;
    const [, invariant, , , automated] = cells(line);
    if (line.startsWith('| [')) {
      validation.set(id, { invariant: plain(invariant), coverage: plain(automated), files: links(automated).filter(({ path }) => path.startsWith('test/')) });
    } else {
      const [, priority, ...checks] = cells(line);
      invariants.set(id, { priority, checks: checks.flatMap(links) });
    }
  }
  const calculations = [...spec.values()].map((row) => {
    const evidence = validation.get(row.id);
    const cases = invariants.get(row.id);
    if (!evidence || !cases) throw new Error(`Missing validation for ${row.id}`);
    const paths = [...new Set<string>([...evidence.files, ...cases.checks].map(({ path }) => path))];
    for (const path of paths) if (!files.has(path)) throw new Error(`No test results for ${row.id} → ${path}`);
    return { ...row, ...evidence, ...cases, testFiles: paths };
  });
  if (spec.size !== validation.size || spec.size !== invariants.size) throw new Error('Spec and validation IDs differ');
  const move = JSON.parse(readFileSync('validation/evidence/elon-move.json', 'utf8'));
  const elon = JSON.parse(readFileSync('validation/cases/10-elon.json', 'utf8'));
  const reserveBefore = elon.flowBefore.metrics.reserveUsd;
  const reserveAfter = elon.metrics.reserveUsd;
  const positionUsd = 1500;
  const fixtures = JSON.parse(readFileSync('validation/evidence/fixtures.json', 'utf8')) as { id: string; test: string }[];
  const fixtureTests = files.get('test/math-spec-evidence.test.tsx') ?? [];
  for (const fixture of fixtures) {
    if (!fixtureTests.some(({ name, status }) => name.endsWith(fixture.test) && status === 'passed')) {
      throw new Error(`Proof fixture has no passing test: ${fixture.test}`);
    }
  }
  const bundle = {
    version: 1,
    suite: { total: report.numTotalTests, passed: report.numPassedTests, skipped: report.numPendingTests },
    calculations, fixtures,
    resultsByFile: Object.fromEntries([...files].filter(([path]) => calculations.some((row) => row.testFiles.includes(path))).sort()),
    guide: {
      token: elon.token.symbol, mint: elon.token.mint, snapshot: elon.snapshot, previousAt: elon.previous.asOf,
      previousState: elon.previous.state, state: elon.expected.state, volume: elon.metrics.volume.h24, move,
      why: elon.expected.why, before: elon.flowBefore.metrics.reserveUsd, after: elon.metrics.reserveUsd,
      illustrativePosition: {
        usd: positionUsd,
        before: { share: positionUsd / reserveBefore, level: exitLevel(positionUsd / reserveBefore) },
        after: { share: positionUsd / reserveAfter, level: exitLevel(positionUsd / reserveAfter) },
      },
      beforeAt: elon.flowBefore.asOf, change: elon.expected.liquidity.change, depth: elon.expected.liquidity.depth,
      poolUrl: elon.evidence.pool, transaction: elon.evidence.largestTrades[0],
    },
  };
  writeFileSync('validation/evidence.json', JSON.stringify(bundle, null, 2) + '\n');
} finally {
  rmSync(directory, { recursive: true });
}
