import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import { plain } from '../shared/marks.ts';
import { fitsPost } from '../shared/share.ts';
import type { Autopsy, MoveQuestions, StateDurability, StructureWindow, TokenLens, TokenRow, Transition } from '../shared/types.ts';
import { exitEstimate, probeExit } from '../server/exit.ts';
import { classify } from '../server/lifecycle/classify.ts';
import { tokenShareModel, tokenTopicModel } from '../server/media/card.ts';
import { readCases } from '../scripts/cases.ts';

/**
 * Business invariants of what a token share says (docs/METHODOLOGY.md#share-card-and-x-draft). The share must state the
 * same finding as the screen it comes from: a move is told with the reason and metrics recorded at it, never with a later
 * snapshot's numbers. Built on a frozen real observation; the moves, grades and runs around it are illustrative.
 */

const c = readCases().find((item) => item.metrics.reserveUsd && item.metrics.reserveUsd > 10000)!;
const asOf = '2026-12-14T02:05:14.127Z';
const moveAt = '2026-12-14T01:49:06.402Z';

function token(state: TokenRow['state'], reason: string): TokenRow {
  const result = classify(c.metrics, null, c.token.poolCreatedAt, Date.parse(asOf), 's');
  const row: TokenRow = {
    ...c.token, image: null, sector: c.token.sector as TokenRow['sector'], firstSeenAt: asOf, sources: [], trendingRank: 1,
    metrics: c.metrics, state, previousState: null, changedAt: null,
    score: 0, signals: result.signals.map((signal) => ({ ...signal, hit: false })), code: result.code, why: result.why, reason,
  };
  return row;
}

const recorded = 'Hourly volume of the last 6h is −51% against the 24h average, after −54% at the previous snapshot.';
const current = 'Hourly volume of the last 6h is −56% against the 24h average, after −51% at the previous snapshot.';
const move = (patch: Partial<Transition> = {}): Transition => ({
  mint: c.token.mint, symbol: 'MET', name: 'Test', image: null, from: 'Alive', to: 'Declining', at: moveAt, reason: recorded,
  detail: '', marketCapUsd: null, volume24h: null, poolCreatedAt: null,
  changes: [{ label: 'Volume rate, 6h ÷ 24h', before: '0.46×', after: '0.49×' }], ...patch,
} as Transition);
const run = (at: string, check: 'held' | 'pending' = 'held'): StateDurability => ({
  level: 'Holding', state: 'Declining', since: at, snapshots: 36, hours: 9.7, taken: 36, recentMoves: 1,
  move: { from: 'Alive', to: 'Declining', at, check, next: null, later: null }, base: null,
  text: ['Holding: Declining since the move.'], outcome: [],
});
const questions: MoveQuestions = {
  rows: [
    { key: 'participants', code: 'ASK_PART_FEWER', answer: 'Mostly fewer traders', kind: 'finding', text: ['t'], evidence: 'state', anchor: 'a', links: [] },
    { key: 'reserve', code: 'ASK_RES_HELD', answer: 'Reserve held', kind: 'finding', text: ['t'], evidence: 'reserve', anchor: 'a', links: [] },
  ],
  lead: { key: 'participants', text: 'Traders −44%, trades per trader −1.9%, 6h windows.' },
};
const holder = exitEstimate({ top: [{ value: 5000, percentage: null, label: null }], top10Percent: null, marketCapUsd: null, fdvUsd: null }, c.metrics.reserveUsd, 's');
const noHolder = exitEstimate({ top: null, top10Percent: null, marketCapUsd: null, fdvUsd: null }, c.metrics.reserveUsd, 's');

const view = (patch: Partial<Autopsy>): Autopsy => ({
  token: token('Declining', current), exit: holder, meta: { asOf } as Autopsy['meta'], snapshotScore: 0, lastMove: move(), watch: null,
  durability: run(moveAt), pin: null, questions, ...patch,
} as Autopsy);
const text = (model: ReturnType<typeof tokenShareModel>) => plain([model.headline, model.dek, ...model.post].join('\n'));
const cardLines = (model: ReturnType<typeof tokenShareModel>) => model.card.columns.flatMap((column) =>
  'lines' in column ? column.lines.map((line) => plain(typeof line === 'string' ? line : line.text)) : []);

describe('a move share tells the move as recorded', () => {
  it('uses the recorded pairs and compares wallet shares only from the selected move windows', () => {
    const meta = { asOf, snapshotId: 9 } as Autopsy['meta'];
    const pin = { move: move({ changes: [{ label: 'Pool reserve', before: '$100.4K', after: '$107.2K' }] }), newer: [] } as unknown as Autopsy['pin'];
    const pairCard = tokenTopicModel(view({ meta, pin }), 'move-metrics')!;
    expect(pairCard.card.columns[0]).toMatchObject({ pairs: [{ label: 'Pool reserve', before: '$100.4K', after: '$107.2K' }] });
    const window = (label: StructureWindow['label'], top5Share: number, trades: number): StructureWindow => ({
      label, top5Share, trades, wallets: 12, from: moveAt, to: asOf, volumeUsd: trades * 10,
      twoSidedWallets: 4, twoSidedShare: 0.3, oneWayWallets: 0, oneWayShare: 0, examples: [],
    });
    const structure: Autopsy['structure'] = { rows: [], material: null, materialSource: null, lead: null, note: null, brief: null, text: [],
      sample: { comparable: true, coverage: 'split', moveAt, windows: [window('Before move', 0.25, 50), window('After move', 0.6, 80)] } };
    const trading = tokenTopicModel(view({ meta, pin, structure }), 'move-trading')!;
    expect(trading.post.join(' ')).toContain('25% → 60%');
    expect(trading.card.columns[1]).toMatchObject({ pairs: [{ label: 'Trades', before: '50', after: '80' },
      { label: 'Volume', before: '$500', after: '$800' }, { label: 'Volume from wallets that bought and sold', before: '30%', after: '30%' }] });
  });

  it('prints the reason recorded at the move, never the newer snapshot reason (MET 01:49: −51%, not −56%)', () => {
    const pinned = view({ pin: { move: move(), newer: [], current: true } as unknown as Autopsy['pin'] });
    for (const model of [tokenShareModel(view({})), tokenShareModel(pinned)]) {
      expect(text(model)).toContain('−51%');
      // The X draft itself, not only the card headline, carries the recorded metric.
      expect(plain(model.post.join(' '))).toContain('−51%');
      expect(text(model)).not.toContain('−56%');
      expect(plain(model.headline)).toMatch(/^Moved from Alive to Declining at 2026-12-14 01:49 UTC/);
      expect(cardLines(model)).toContain(recorded);
      // The headline names the rule's main clause; the whole recorded reason is the first column, not repeated above it.
      expect(plain(model.headline)).toContain('Hourly volume of the last 6h is −51% against the 24h average.');
      expect(plain(model.headline)).not.toContain('after −54%');
    }
  });

  it('leads a pinned move with the move, not with the grade of the snapshot shown', () => {
    const watch = { grade: 'Golden', checks: [] } as unknown as TokenLens;
    const model = tokenShareModel(view({ token: token('Alive', '3,286 trades from 1,020 wallets in 24h'), watch,
      lastMove: move({ from: 'Declining', to: 'Alive', reason: '1,105 wallets made 3,720 trades in 24h.' }),
      durability: { ...run(moveAt), state: 'Alive' } }));
    expect(plain(model.headline)).toMatch(/^Moved from Declining to Alive/);
    expect(text(model)).not.toContain('Golden in this snapshot');
    expect(text(model)).not.toContain('3,286');
    expect(plain(model.post[0])).toContain('Declining → Alive');
  });

  it('names how the move did after it only when the run is that move\'s run', () => {
    expect(text(tokenShareModel(view({})))).toMatch(/Held (through )?36 (later )?snapshots(,| over) 9\.7h\./);
    expect(text(tokenShareModel(view({ durability: run('2026-12-13T10:00:00.000Z') })))).not.toMatch(/Held through/);
  });

  it('carries what changed in the market for the move shown, and never for a move a later one left behind', () => {
    const shown = tokenShareModel(view({}));
    expect(shown.card.columns.map((column) => column.title)).toContain('What changed in the market');
    const left = tokenShareModel(view({ token: token('Alive', current), lastMove: move(),
      pin: { move: move(), newer: [move({ from: 'Declining', to: 'Alive', at: '2026-12-14T03:00:00.000Z' })], current: false } as unknown as Autopsy['pin'] }));
    expect(left.card.columns.map((column) => column.title)).not.toContain('What changed in the market');
    expect(text(left)).toContain('Later: Declining → Alive');
  });

  it('prints no Zombie signal count of a later snapshot for an earlier move', () => {
    const model = tokenShareModel(view({ snapshotScore: 2, lastMove: move({ to: 'Zombie', reason: '3 of 5 signals fired.' }), token: token('Zombie', '2 of 5 signals fired'),
      durability: { ...run(moveAt), state: 'Zombie' } }));
    expect(plain(model.post[0])).not.toMatch(/2 of 5/);
    expect(model.post.map(plain)).toContain('Heuristic signals.');
  });
});

describe('every token share', () => {
  const variants: [string, Autopsy][] = [
    ['move', view({})],
    ['pinned move', view({ pin: { move: move(), newer: [], current: true } as unknown as Autopsy['pin'] })],
    ['state, holder unknown', view({ lastMove: null, durability: undefined, questions: null, exit: noHolder, token: token('Alive', '1,791 trades from 618 wallets in 24h') })],
    ['move, holder unknown', view({ exit: noHolder })],
  ];
  for (const [name, input] of variants) {
    describe(name, () => {
      const model = tokenShareModel(input);
      it('fits one X post with attribution and the snapshot time', () => {
        expect(fitsPost(model.post)).toBe(true);
        expect(model.post.map(plain)).toContain('Snapshot 2026-12-14 02:05 UTC.');
      });
      it('never draws an empty Exit meter or prints Exit Unknown when a reserve is known', () => {
        for (const column of model.card.columns) if ('meter' in column) expect(column.meter.value).not.toBeNull();
        expect(text(model)).not.toMatch(/Exit Capacity is Unknown|Exit Capacity Unknown/);
      });
      it('says "estimate by reserve" wherever a position is sized', () => {
        const sized = model.post.some((line) => /Exit (Capacity )?(High|Medium|Low)/.test(plain(line)))
          || model.card.columns.some((column) => 'meter' in column);
        if (sized) expect(plain([...model.post, ...model.card.notices.filter(Boolean) as string[]].join(' '))).toMatch(/estimate by reserve/i);
      });
      it('draws no arrow on the card, whose font has none', () => {
        expect([plain(model.headline), plain(model.dek ?? ''), ...cardLines(model)].join(' ')).not.toContain('→');
      });
    });
  }

  it('sizes the reference position when the holder is unknown', () => {
    const model = tokenShareModel(variants[2][1]);
    const probe = probeExit(c.metrics.reserveUsd);
    expect(model.card.columns.map((column) => column.title)).toContain(`Exit Capacity · $${m.positionProbeUsd / 1000}K reference`);
    expect(model.post.map(plain).join(' ')).toContain(`$1K position: Exit ${probe.level}`);
  });
});
