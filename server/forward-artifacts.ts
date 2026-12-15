import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { forwardDir, forwardResults } from './forward.ts';

export function forwardSeals() {
  const ledger = `${forwardDir}ledger.csv`;
  if (!existsSync(ledger)) return [];
  return readFileSync(ledger, 'utf8').trim().split(/\r?\n/).slice(1).map((line) => {
    const [id, snapshotAsOf, lockedAt, methodology, rules, tokens, sha256] = line.split(',');
    const file = forwardArtifact(id, 'json');
    return {
      id, snapshotAsOf, lockedAt, methodology, rules, tokens: Number(tokens), sha256,
      hashMatches: file !== null && createHash('sha256').update(readFileSync(file)).digest('hex') === sha256,
      timestampReceipt: forwardArtifact(id, 'ots') !== null,
    };
  }).reverse();
}

export function forwardArtifact(id: string, kind: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{4}Z$/.test(id)) return null;
  const path = kind === 'json' ? `locks/${id}.json`
    : kind === 'ots' ? `locks/${id}.json.ots`
    : /^h(24|48)$/.test(kind) ? `grades/${id}-${kind}.json` : null;
  return path && existsSync(forwardDir + path) ? forwardDir + path : null;
}

export function forwardCsv() {
  const ledger = `${forwardDir}ledger.csv`;
  return existsSync(ledger) ? readFileSync(ledger, 'utf8') : null;
}

export function forwardOutcomesCsv() {
  const rows = forwardResults().graded.flatMap((grade) => grade.ageBreakdown.map((row) => [
    grade.lock, grade.rules, grade.horizon, grade.gradedAt, row.state, row.age,
    row.locked, row.read, row.faded, row.read - row.faded, row.locked - row.read,
  ].join(',')));
  return ['lock,rules,horizon_hours,graded_at,state_at_lock,pool_age_at_lock,locked,reread,faded,persisted,unread', ...rows, ''].join('\n');
}
