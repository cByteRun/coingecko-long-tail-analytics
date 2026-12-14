import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import { plain } from '../shared/marks.ts';
import { fitsPost, xFooter, xLength, xLimit } from '../shared/share.ts';
import type { Autopsy, TokenRow, Transition } from '../shared/types.ts';
import { check, format } from '../server/copy/render.ts';
import { marketRead, tokenRead } from '../server/copy/read.ts';
import { stateShort } from '../server/copy/narratives.ts';
import { tokenLens } from '../server/copy/watch.ts';
import { exitEstimate, exitLevel, probeExit } from '../server/exit.ts';
import { classify } from '../server/lifecycle/classify.ts';
import { tokenShare } from '../server/media/card.ts';
import { caseDir, readCases, type Case } from '../scripts/cases.ts';

/**
 * One finding reads the same on every surface. Built from the frozen real cases (validation/cases), the Token Screener
 * row, its preview read, Token Autopsy's read, the PNG card and the X draft must agree on the state, the score and
 * both Exit Capacity levels, and carry the required notices.
 */

const cases = readCases();

/** The Screener row the server would build from a case's snapshot observation. */
function row(c: Case): TokenRow {
  const asOf = Date.parse(c.snapshot.asOf);
  const result = classify(c.metrics, c.previous ? { state: c.previous.state, reserveUsd: c.previous.reserveUsd, metrics: c.previous.metrics ?? null } : null,
    c.token.poolCreatedAt, asOf, `${c.token.mint}|${c.snapshot.asOf}`);
  const token: TokenRow = {
    ...c.token, image: null, sector: c.token.sector as TokenRow['sector'], firstSeenAt: c.snapshot.asOf, sources: [], trendingRank: c.snapshot.trendingRank,
    metrics: c.metrics, state: result.state, previousState: c.previous?.state ?? null, changedAt: null,
    score: result.score, signals: result.signals, code: result.code, why: result.why, reason: '',
  };
  token.reason = stateShort(token);
  const { share, level } = probeExit(c.metrics.reserveUsd);
  return { ...token, probe: { share, level } };
}

const move = (c: Case, token: TokenRow): Transition | null => (c.transition ? {
  mint: token.mint, symbol: token.symbol, name: token.name, image: null, from: c.transition.from, to: c.transition.to,
  at: c.snapshot.asOf, reason: c.transition.reason, volume24h: c.metrics.volume.h24, changes: [],
} as unknown as Transition : null);

const words = (text: string | null | undefined) => plain(text ?? '');

describe('one finding on every surface (frozen real cases)', () => {
  for (const c of cases) {
    describe(`${c.id} ${c.token.symbol}`, () => {
      const token = row(c);
      const lastMove = move(c, token);
      const seed = `${c.token.mint}|${c.snapshot.asOf}`;
      const exit = exitEstimate(c.holders, c.metrics.reserveUsd, seed);
      const preview = tokenRead({ token, lastMove, asOf: c.snapshot.asOf });
      const autopsy = tokenRead({ token, lastMove, asOf: c.snapshot.asOf, exit });
      let share: { post: string[]; png: string };
      let post: string[];
      beforeAll(async () => {
        share = await tokenShare({ token, exit, snapshotScore: token.score, lastMove, meta: { asOf: c.snapshot.asOf } } as unknown as Autopsy);
        post = share.post.map(plain);
      }, 30000);

      it('the Screener column, its preview and Autopsy size the same reference position', () => {
        const probe = probeExit(c.metrics.reserveUsd);
        expect(token.probe).toEqual({ share: probe.share, level: probe.level });
        expect(preview.visual.exit).toMatchObject({ basis: 'probe', level: probe.level, share: probe.share, probe });
        expect(autopsy.visual.exit!.probe).toEqual(probe);
      });

      it('each Exit tag names whose position it sizes and its level', () => {
        expect(words(preview.tags.position)).toContain(probeExit(c.metrics.reserveUsd).level === 'Unknown' ? '' : `${format({ kind: 'usd', value: m.positionProbeUsd })} position`);
        if (exit.level !== 'Unknown') {
          expect(autopsy.visual.exit).toMatchObject({ basis: 'holder', level: exit.level, share: exit.shareOfReserve });
          expect(words(autopsy.tags.position)).toBe(`Top holder: Exit ${exit.level}`);
          expect(exit.level).toBe(exitLevel(exit.shareOfReserve));
        }
      });

      it('the read counts the same signals as the row', () => {
        for (const read of [preview, autopsy]) {
          expect(read.visual.signals!.fired).toBe(token.signals.filter((signal) => signal.hit).length);
          expect(read.visual.signals!.fired).toBe(token.score);
          expect(read.visual.move!.to).toBe(token.state);
        }
        if (token.state === 'Zombie') expect(words(preview.tags.why)).toContain(`${token.score} of ${m.signalCount}`);
      });

      it('the X draft names the state, the score and the holder Exit level from Autopsy', () => {
        expect(post[0]).toContain(token.state);
        if (token.state === 'Zombie') expect(post[0]).toContain(`${token.score} of ${m.signalCount}`);
        // A move post (a move into the state read) leads with the move, its recorded rule and its outcome; the position against the reserve is supporting
        // context and joins when it fits. A state post always carries it.
        const exitLine = post.find((line) => /Exit (Capacity )?(High|Medium|Low|Unknown)/.test(line));
        const intoState = lastMove && lastMove.to === token.state ? lastMove : null;
        if (!intoState) expect(exitLine).toBeDefined();
        if (exitLine) {
          expect(exitLine).toContain(exit.level === 'Unknown' ? `position: Exit ${probeExit(c.metrics.reserveUsd).level}` : `Exit Capacity ${exit.level}`);
          expect(exitLine).toMatch(/estimate by reserve/i);
        }
        // The recorded reason of the move, not the snapshot's own reason, explains it.
        if (intoState) expect(post.some((line) => line.includes(intoState.reason.slice(1, 25)))).toBe(true);
      });

      it('the X draft fits one post with attribution and keeps every required notice', () => {
        expect(fitsPost(share.post)).toBe(true);
        expect(xLength([...post, xFooter].join('\n'))).toBeLessThanOrEqual(xLimit);
        expect(post.some((line) => line.includes(format({ kind: 'time', value: c.snapshot.asOf })))).toBe(true);
        if (token.state === 'Zombie' || token.score >= m.zombieScore) expect(post).toContain('Heuristic signals.');
      });

      it('the PNG renders', () => {
        expect(Buffer.from(share.png, 'base64').subarray(1, 4).toString()).toBe('PNG');
      });

      it('every read line passes the wording checks and carries the required notices', () => {
        for (const read of [preview, autopsy]) {
          const lines = [read.what, ...read.why, read.position, ...Object.values(read.tags), ...read.notices].filter((line): line is string => !!line);
          for (const line of lines) {
            expect(check(plain(line), []).filter((problem) => problem !== 'number not traced to a slot'), line).toEqual([]);
            expect(plain(line)).not.toMatch(/undefined|NaN|null|\{\{/);
          }
          if (token.state === 'Zombie') expect(read.notices.join(' ')).toMatch(/heuristic signals/i);
          if (read.visual.exit!.level !== 'Unknown') expect(read.notices.join(' ')).toMatch(/Estimate by reserve/);
        }
      });
    });
  }
});

describe('market read', () => {
  const rows = cases.map(row);
  const moves = cases.flatMap((c, index) => (move(c, rows[index]) ? [move(c, rows[index])!] : []));
  const counted = moves.map((item) => ({ mint: item.mint, to: item.to }));
  const read = marketRead(rows, moves, counted, 'What happened.', 'market|seed');
  const zombies = rows.filter((item) => item.state === 'Zombie');

  it('counts moves into each state from the same list as its label', () => {
    expect(read.visual.moves!.into.reduce((sum, item) => sum + item.count, 0)).toBe(counted.filter((item) => item.to !== 'Unknown').length);
    expect(words(read.tags.what)).toContain(`${counted.length} moves`);
  });

  it('draws one Exit dot per Zombie pool with the same rule as the Screener column', () => {
    const levels = zombies.filter((item) => (item.metrics.reserveUsd ?? 0) > 0).map((item) => probeExit(item.metrics.reserveUsd).level);
    expect(read.visual.pools!.levels).toEqual(levels);
    if (levels.length) expect(words(read.tags.position)).toContain(`${levels.filter((level) => level !== 'High').length} of ${levels.length}`);
  });

  it('never counts a signal in more Zombie pools than there are', () => {
    if (read.visual.topSignal) {
      expect(read.visual.topSignal.of).toBe(zombies.length);
      expect(read.visual.topSignal.count).toBeLessThanOrEqual(read.visual.topSignal.of);
    }
  });
});

it.each(['Golden', 'Clean'] as const)('keeps %s evidence and room for a source link in a compact X draft', async (grade) => {
  // Illustrative grades exercising a long non-ASCII ticker and large wallet counts.
  const sample = cases.find((item) => row(item).state === 'Alive')!;
  const reference = row(sample);
  const token = {
    ...reference, symbol: '猫'.repeat(18), score: m.golden.maxSignals, state: grade === 'Golden' ? 'Golden' as const : reference.state, code: grade === 'Golden' ? 'STATE_GOLDEN' as const : reference.code,
    metrics: {
      ...reference.metrics, reserveUsd: m.golden.minReserve,
      wallets: { ...reference.metrics.wallets, h24: 105000 },
      buyers24h: grade === 'Golden' ? 75000 : 15000, sellers24h: 32000,
      golden: {
        read: 'hold' as const, readAt: sample.snapshot.asOf, from: sample.snapshot.asOf, to: sample.snapshot.asOf, trades: 40, complete: true,
        setupAt: sample.snapshot.asOf, flow1h: { buyUsd: 1300, sellUsd: 1000, wallets: 60, twoWay: 6 },
        flow6h: { buyUsd: grade === 'Golden' ? 13000 : 9000, sellUsd: 10000, wallets: 400, twoWay: 40 },
        entries: [{ wallet: 'W1', boughtUsd: 4000, soldUsd: 0, entryShare: 0.02 }, { wallet: 'W2', boughtUsd: 3500, soldUsd: 0, entryShare: 0.0175 }],
        holders: 5000, holderChange: 0.05, reserveChange: 0,
      },
    },
  };
  const asOf = sample.snapshot.asOf;
  const watch = tokenLens(token, [token], new Date(asOf));
  expect(watch.grade).toBe(grade);
  const exit = exitEstimate({ top: [{ value: m.positionProbeUsd, percentage: null, label: null }], top10Percent: null,
    marketCapUsd: null, fdvUsd: null }, token.metrics.reserveUsd, asOf);
  const share = await tokenShare({ token, exit, watch, snapshotScore: token.score, lastMove: null, meta: { asOf } } as Autopsy);
  const text = share.post.join('\n');
  expect(text).toContain(`${token.state} · ${grade}.`);
  if (grade === 'Golden') expect(text).toMatch(/[Hh]eld at the next snapshot: 2 of 2 large entries kept/);
  else expect(text).toMatch(/0 Zombie signals.*Golden gap(?:s: clean net flow|: clean net flow −10(?:\.0)?% in 6h, 20% needed)/);
  expect(text).toMatch(/Holder.*estimate by reserve/i);
  expect(fitsPost(share.post)).toBe(true);
  expect(Buffer.from(share.png, 'base64').subarray(1, 4).toString()).toBe('PNG');
});

describe('a pinned finding a later move left behind', () => {
  // Illustrative: a frozen case's observation with a pinned Alive → Declining move and a later move into its state.
  const c = cases.find((item) => item.transition) ?? cases[0];
  const token = row(c);
  const pinned = { ...move(c, token) ?? {}, from: 'Alive', to: token.state === 'Declining' ? 'Zombie' : 'Declining', at: '2026-12-12T10:00:00.000Z', reason: 'pinned reason' } as Transition;
  const later = { ...pinned, from: pinned.to, to: token.state, at: c.snapshot.asOf } as Transition;
  const exit = exitEstimate(c.holders, c.metrics.reserveUsd, 'pin');

  it('names the pinned move and the later one, not the snapshot state as the finding', async () => {
    const share = await tokenShare({ token, exit, snapshotScore: token.score, lastMove: pinned, meta: { asOf: c.snapshot.asOf },
      pin: { move: pinned, newer: [later], current: false } } as unknown as Autopsy);
    const post = share.post.map(plain);
    expect(post[0]).toContain(`${pinned.from} → ${pinned.to}`);
    expect(post.some((line) => line.includes(`Later: ${later.from} → ${later.to}`))).toBe(true);
    expect(share.state).toBe(pinned.to);
    expect(plain(share.dek ?? '')).toMatch(/Recorded after this move: 1 more/);
    // The card font has no arrow glyph.
    expect(`${share.headline} ${share.dek}`).not.toContain('→');
    expect(fitsPost(share.post)).toBe(true);
  }, 30000);

  it('reads the pinned move in the token read', () => {
    const read = tokenRead({ token, lastMove: pinned, pinned: true, asOf: c.snapshot.asOf });
    expect(read.visual.move).toMatchObject({ from: pinned.from, to: pinned.to });
    expect(plain(read.what)).toContain(pinned.to);
  });
});

describe('frozen case inputs are locked', () => {
  // SHA-256 of each case without `expected`. Inputs are real CoinGecko observations; only `pnpm validate:replay --write`
  // may change `expected`. A new case adds its line here when it is frozen.
  const lock = JSON.parse(readFileSync('validation/cases.lock.json', 'utf8')) as Record<string, string>;
  const files = Object.keys(lock);

  it('every case is in the lock and every locked case exists', () => {
    expect(files.sort()).toEqual(readdirSync(caseDir).filter((file) => file.endsWith('.json')).sort());
  });

  for (const file of files) {
    it(`${file} inputs are unchanged`, () => {
      const { expected: _expected, ...inputs } = JSON.parse(readFileSync(`${caseDir}/${file}`, 'utf8'));
      expect(createHash('sha256').update(JSON.stringify(inputs)).digest('hex')).toBe(lock[file]);
    });
  }
});
