/**
 * Snapshot audit: does every screen say what the stored snapshot says?
 *
 *   node scripts/audit-snapshot.ts [--snapshot <id>] [--live]
 *
 * 1. Rules. Every observation is classified again from its stored inputs, by the classifier and by an oracle written
 *    from the Methodology tables. Stored state, rule code, score and signals must agree with both.
 * 2. Counters. Market Pulse counts in each scope equal the rows they count; Daily Brief moves equal the transitions;
 *    Token Screener grades, Golden checks and reference positions follow their rules.
 * 3. Text. Every generated string served by Market Pulse, Token Screener, token reads and Daily Research is complete
 *    and passes the wording checks.
 * 4. Extremes. The most Zombie, most dead, most Golden, most declining and most reviving tokens with their evidence.
 *    --live reads each one's pool again through the CoinGecko client and reports how far the snapshot has drifted.
 * Exit code 1 when a check fails. Record the result in docs/VALIDATION_OBSERVATIONS.md#snapshot-audit.
 */
import { methodology as m, states } from '../shared/methodology.ts';
import { plain } from '../shared/marks.ts';
import type { Metrics, State, StateCode, TokenRow } from '../shared/types.ts';
import { history as readHistory, snapshot as readSnapshot, timeline, tokens } from '../server/storage/store.ts';
import { classify } from '../server/lifecycle/classify.ts';
import { poolAge } from '../server/detectors/zombie.ts';
import { rates } from '../server/copy/narratives.ts';
import { pulse } from '../server/views/pulse.ts';
import { rowRead, screener } from '../server/views/screener.ts';
import { readReport, reportUpdate, withRead } from '../server/media/daily.ts';
import { lifecycleMoves, snapshotHistory } from '../server/store.ts';
import { oracleGrade, oracleState, rowProblems, textProblems } from './invariants.ts';

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const live = process.argv.includes('--live');
const failures: string[] = [];
const section = (title: string) => console.log(`\n## ${title}`);
const verdict = (label: string, problems: string[], n?: number, limit = 8) => {
  const ok = problems.length === 0;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${n != null ? ` (${n - new Set(problems.map((p) => p.split(':')[0])).size} of ${n} clean)` : ''}`);
  for (const problem of problems.slice(0, limit)) console.log(`      ${problem}`);
  if (problems.length > limit) console.log(`      … ${problems.length - limit} more`);
  if (!ok) failures.push(label);
};
const iso = (date: Date | string) => new Date(date).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

const history = await snapshotHistory();
const requested = arg('snapshot');
const snapshot = requested ? history.find((item) => item.id === Number(requested)) ?? (await snapshotHistory(Number(requested)))[0] : history[0];
if (!snapshot) { console.log('No snapshot to audit.'); process.exit(0); }
const asOf = snapshot.asOf;
const now = asOf.getTime();
console.log(`# Snapshot audit · methodology ${m.version} · snapshot ${snapshot.id} at ${iso(asOf)}`);

// ── 1. Rules ───────────────────────────────────────────────────────────────────────────────────────────────────
section('1. States follow the rules');
const [known, line] = [await tokens(), await timeline()];
const stored = (await readSnapshot(snapshot.id))!.rows;
const before = new Map<string, { state: State; code: StateCode | null; metrics: Metrics; reserveHigh: number | null }>();
let thinned = 0;
for (const { mint } of stored) {
  const readings = line.readings(mint, now - 1);
  if (!readings.length) continue;
  const last = (await readHistory(mint)).readings.filter((reading) => reading.at < asOf.toISOString()).at(-1);
  // The reading the snapshot classified against is no longer stored in full: the row cannot be replayed.
  if (!last || Date.parse(last.at) !== readings.at(-1)!.t) { thinned++; continue; }
  const reserves = readings.filter(({ t, reserve }) => t >= now - m.reserveWindowHours * 3600000 && reserve != null).map(({ reserve }) => reserve!);
  before.set(mint, { state: last.state, code: last.code as StateCode | null, metrics: last.metrics, reserveHigh: reserves.length ? Math.max(...reserves) : null });
}
if (thinned) console.log(`      ${thinned} tokens have a thinned previous reading and are not replayed`);
const replay: string[] = [];
const oracle: string[] = [];
for (const row of stored) {
  const previous = before.get(row.mint) ?? null;
  if (!previous && line.readings(row.mint, now - 1).length) continue;
  const created = known.get(row.mint)?.poolCreatedAt ?? null;
  const again = classify(row.metrics, previous ? { state: previous.state, code: previous.code, reserveUsd: previous.metrics.reserveUsd, reserveHigh: previous.reserveHigh, metrics: previous.metrics } : null, created, now);
  if (again.state !== row.state || (row.code && again.code !== row.code) || again.score !== row.score) {
    replay.push(`${row.mint}: stored ${row.state}/${row.code}/${row.score}, rules give ${again.state}/${again.code}/${again.score}`);
  }
  const expected = oracleState({ metrics: row.metrics, previous: previous ? { state: previous.state, code: previous.code, metrics: previous.metrics, reserveHigh: previous.reserveHigh } : null, ageHours: poolAge(created, now), now });
  if (expected.state !== again.state || expected.code !== again.code) oracle.push(`${row.mint}: classifier ${again.code}, Methodology table ${expected.code}`);
}
verdict('stored state, code and score reproduce from stored inputs', replay, stored.length);
verdict('classifier matches the Methodology oracle', oracle, stored.length);

const board = await screener(snapshot.id);
const rows = board.tokens;
const trending = rows.filter((row) => row.trendingRank != null);
const rowIssues = rows.flatMap((row) => rowProblems(row).map((problem) => `${row.mint} ${row.symbol}: ${problem}`));
verdict('each Token Screener row: score, signals, code, floors, reference position, grade, Golden checks', rowIssues, rows.length);

// ── 2. Counters ────────────────────────────────────────────────────────────────────────────────────────────────
section('2. Counters equal the lists they count');
const counter: string[] = [];
const byState = (list: TokenRow[], state: State) => list.filter((row) => row.state === state).length;
const scopes = { trending, all: rows, watch: trending.filter((row) => oracleGrade(row) != null) } as const;
const pulses = {} as Record<keyof typeof scopes, Awaited<ReturnType<typeof pulse>>>;
for (const scope of Object.keys(scopes) as (keyof typeof scopes)[]) {
  const view = await pulse(7, scope, snapshot.id);
  pulses[scope] = view;
  const list = scopes[scope];
  if (view.insight.total !== list.length) counter.push(`${scope}: insight.total ${view.insight.total}, rows ${list.length}`);
  if (view.insight.zombies !== byState(list, 'Zombie')) counter.push(`${scope}: insight.zombies ${view.insight.zombies}, Zombie rows ${byState(list, 'Zombie')}`);
  for (const card of view.states) if (card.count !== byState(list, card.state)) counter.push(`${scope}: ${card.state} card ${card.count}, rows ${byState(list, card.state)}`);
  const sum = view.states.reduce((total, card) => total + card.count, 0);
  if (sum !== list.length) counter.push(`${scope}: state cards add to ${sum} of ${list.length}`);
  if (view.brief) {
    const into = view.brief.into.reduce((total, item) => total + item.count, 0);
    if (into !== view.brief.moved) counter.push(`${scope}: brief tiles add to ${into}, brief.moved ${view.brief.moved}`);
    const inView = new Set(list.map((row) => row.mint));
    const moves = (await lifecycleMoves(new Date(view.brief.since), asOf)).filter((move) => inView.has(move.mint));
    if (moves.length !== view.brief.moved) counter.push(`${scope}: brief.moved ${view.brief.moved}, transitions ${moves.length}`);
    for (const item of view.brief.into) {
      const n = moves.filter((move) => move.to === item.state).length;
      if (n !== item.count) counter.push(`${scope}: brief into ${item.state} ${item.count}, transitions ${n}`);
    }
    for (const move of view.transitions) {
      if (move.from === 'Unknown' || move.to === 'Unknown') counter.push(`${scope}: transition list shows ${move.from} → ${move.to}`);
      if (!inView.has(move.mint)) counter.push(`${scope}: transition of ${move.symbol} outside the view`);
    }
    // A token that moved into a state and is in it now is what the Screener filter "state + recorded transition" lists.
    const stillThere = moves.filter((move) => list.find((row) => row.mint === move.mint)?.state === move.to).length;
    console.log(`      ${scope}: ${view.brief.moved} moves since ${iso(view.brief.since)}; ${stillThere} of ${moves.length} tokens are still in the state they moved into`);
  }
}
const watch = pulses.trending.watch;
if (watch) {
  for (const item of watch.grades) {
    const n = trending.filter((row) => oracleGrade(row) === item.grade).length;
    if (item.count !== n) counter.push(`watch ${item.grade} count ${item.count}, rule gives ${n}`);
    if (item.example && oracleGrade(trending.find((row) => row.mint === item.example!.mint) ?? ({ state: 'Unknown', score: 0, metrics: rows[0].metrics } as TokenRow)) !== item.grade) {
      counter.push(`watch ${item.grade} example ${item.example.symbol} does not have that grade`);
    }
  }
  if (watch.coverage) {
    const candidates = trending.filter((row) => oracleGrade(row) != null);
    if (watch.coverage.candidates !== candidates.length) counter.push(`watch coverage ${watch.coverage.candidates} candidates, rule gives ${candidates.length}`);
    const golden = candidates.filter((row) => oracleGrade(row) === 'Golden').length;
    if (watch.coverage.golden !== golden) counter.push(`watch coverage ${watch.coverage.golden} Golden, rule gives ${golden}`);
  }
}
const lensed = trending.filter((row) => row.lens).length;
const watchable = trending.filter((row) => oracleGrade(row) != null).length;
if (lensed !== watchable) counter.push(`Snapshot watchlist ${lensed} rows, rule gives ${watchable}`);
verdict('Market Pulse, Daily Brief, Tokens to watch and Snapshot watchlist counts', counter);

// ── 3. Text ────────────────────────────────────────────────────────────────────────────────────────────────────
section('3. Generated text is complete');
const texts: string[] = [];
// The Snapshot watchlist scope shows the lifecycle mix without a Zombie headline (Methodology, Market and cohort findings).
for (const [scope, view] of Object.entries(pulses)) texts.push(...textProblems(scope === 'watch' ? { ...view, narrative: null } : view, `pulse.${scope}`));
texts.push(...textProblems(board, 'screener'));
const sample = [...trending].sort((a, b) => (a.trendingRank ?? 0) - (b.trendingRank ?? 0));
for (const row of sample) {
  const read = await rowRead(row.mint, snapshot.id);
  if (!read) texts.push(`read ${row.symbol}: missing`);
  else texts.push(...textProblems(read, `read.${row.symbol}`));
}
const report = await readReport(undefined, asOf);
if (report) {
  const full = await withRead(report);
  texts.push(...textProblems(full, 'research'));
  const update = await reportUpdate(report);
  if (update) texts.push(...textProblems(update, 'research.update'));
  if (full.watchCoverage && full.watch.length > Math.min(m.watch.rows, full.watchCoverage.candidates)) texts.push(`research: ${full.watch.length} rows for ${full.watchCoverage.candidates} candidates`);
}
verdict(`text of Market Pulse (3 scopes), Token Screener, ${sample.length} token reads${report ? ' and Daily Research' : ''}`, texts);

// Each state's read leads with its rule: a Zombie names its signal count, an Unknown names what is missing.
const named: string[] = [];
for (const row of trending) {
  const why = plain(row.why);
  if (row.state === 'Zombie' && !why.includes(String(row.score))) named.push(`${row.symbol}: Zombie reason does not give its ${row.score} signals`);
  if (row.code === 'STATE_UNKNOWN_FEW_TRADES' && !why.includes(String(row.metrics.trades.h24))) named.push(`${row.symbol}: Unknown reason does not give its ${row.metrics.trades.h24} trades`);
}
verdict('reasons name their rule values', named, trending.length);

// ── 4. Extremes ────────────────────────────────────────────────────────────────────────────────────────────────
section('4. Extreme tokens and their evidence');
const pick = (label: string, list: TokenRow[], key: (row: TokenRow) => number) => {
  const row = [...list].sort((a, b) => key(b) - key(a))[0];
  return row ? { label, row } : null;
};
const pool = (row: TokenRow) => `https://www.geckoterminal.com/solana/pools/${row.pool}`;
const extremes = [
  pick('Most Zombie: most signals, then turnover', rows.filter((row) => row.state === 'Zombie'),
    (row) => row.score * 1e6 + Math.min(999999, (row.metrics.volume.h24 ?? 0) / (row.metrics.reserveUsd || 1))),
  pick('Most dead: Dormant with the largest idle reserve', rows.filter((row) => row.state === 'Dormant'), (row) => row.metrics.reserveUsd ?? 0),
  pick('Most Golden: Golden with the most 24h wallets', rows.filter((row) => row.lens?.grade === 'Golden'), (row) => row.metrics.wallets.h24 ?? 0),
  pick('Most alive: Alive with no signal and the most 24h wallets', rows.filter((row) => row.state === 'Alive' && row.score === 0), (row) => row.metrics.wallets.h24 ?? 0),
  pick('Most declining: Declining with the slowest 6h rate', rows.filter((row) => row.state === 'Declining'), (row) => -(rates(row.metrics).rateChange ?? 0)),
  pick('Most reviving: Reviving with the highest rate ratio', rows.filter((row) => row.state === 'Reviving'), (row) => rates(row.metrics).rateRatio ?? 0),
].filter((item): item is NonNullable<typeof item> => item != null);
const drift: string[] = [];
for (const { label, row } of extremes) {
  const x = row.metrics;
  console.log(`\n${label}: $${row.symbol} ${row.state} · ${row.code} · ${row.score} signals${row.lens?.grade ? ` · ${row.lens.grade}` : ''}`);
  console.log(`  reserve ${x.reserveUsd ?? '—'} · vol24 ${x.volume.h24 ?? '—'} · vol6 ${x.volume.h6 ?? '—'} · trades24 ${x.trades.h24 ?? '—'} · wallets24 ${x.wallets.h24 ?? '—'} · buyers/sellers ${x.buyers24h ?? '—'}/${x.sellers24h ?? '—'}`);
  console.log(`  why: ${plain(row.why)}`);
  if (row.lens) console.log(`  watch: ${plain(row.lens.reason)} | ${plain(row.lens.interest)}`);
  console.log(`  ${pool(row)}`);
  if (live) {
    const { cgUncached, solana } = await import('../server/coingecko.ts');
    const { normalizePool } = await import('../server/universe/pools.ts');
    try {
      const response = await cgUncached(`${solana}/pools/${row.pool}`, { include: 'base_token,dex' });
      const included = new Map<string, unknown>(((response.included ?? []) as { id: string }[]).map((item) => [item.id, item]));
      const fresh = normalizePool(response.data, included);
      if (!fresh) { drift.push(`${row.symbol}: pool not readable now`); continue; }
      const y = fresh.metrics;
      const change = (a: number | null, b: number | null) => (a && b != null ? `${((b / a - 1) * 100).toFixed(0)}%` : '—');
      const minutes = Math.round((Date.now() - now) / 60000);
      // Same previous observation as the snapshot had, so only the fresher pool reading differs.
      const prior = before.get(row.mint);
      const state = classify(y, prior ? { state: prior.state, reserveUsd: prior.metrics.reserveUsd, reserveHigh: prior.reserveHigh, metrics: prior.metrics } : null, row.poolCreatedAt, Date.now()).state;
      console.log(`  live after ${minutes} min: reserve ${change(x.reserveUsd, y.reserveUsd)}, vol24 ${change(x.volume.h24, y.volume.h24)}, trades24 ${change(x.trades.h24, y.trades.h24)}, wallets24 ${change(x.wallets.h24, y.wallets.h24)} → rules give ${state} now`);
    } catch (error) {
      drift.push(`${row.symbol}: ${(error as Error).message}`);
    }
  }
}
if (live) verdict('extreme pools readable again', drift);

const tally = states.map((state) => `${state} ${byState(rows, state)}`).join(', ');
console.log(`\nObserved ${rows.length} tokens (${trending.length} trending): ${tally}.`);
console.log(failures.length ? `\n${failures.length} check(s) failed: ${failures.join('; ')}` : '\nAll checks passed.');
process.exit(failures.length ? 1 : 0);
