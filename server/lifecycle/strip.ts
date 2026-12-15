import { aliveStates, methodology as m, states } from '../../shared/methodology.ts';
import type { AnswerTone, ExitLevel, State, StateOutcome, Trade, WhoGroup, WhoTrades, WhoVerdict } from '../../shared/types.ts';
import { say, slot } from '../copy/render.ts';
import { depthBand } from '../../shared/regime.ts';

/**
 * Token Autopsy decision strip, docs/METHODOLOGY.md#decision-strip. Two readings the page did not have in one place:
 * who made the trade window's volume, by what each wallet did in it, and what became of observed tokens in this state a
 * day on. Both describe observed trading and recorded states; neither names a role nor gives a probability.
 */

const groupName: Record<WhoGroup, string> = {
  entry: 'wallets that bought a large entry and held',
  buyOnly: 'wallets that only bought',
  twoWay: 'wallets that bought and sold',
  sellOnly: 'wallets that only sold',
};
const verdictOf: Record<WhoGroup, [WhoVerdict, AnswerTone]> = {
  entry: ['Large entries held', 'firm'], buyOnly: ['Bought only', 'neutral'], twoWay: ['Both sides', 'weak'], sellOnly: ['Sold only', 'watch'],
};

/** The group of one wallet in the window. A large entry is the Golden rule's; it is checked before both sides. */
export function groupOf(row: { bought: number; sold: number; buys: number; sells: number }, reserveUsd: number | null): WhoGroup {
  if (reserveUsd && row.bought >= m.golden.entryShare * reserveUsd && row.sold <= (1 - m.golden.holdConviction) * row.bought) return 'entry';
  if (row.buys > 0 && row.sells > 0) return 'twoWay';
  return row.buys > 0 ? 'buyOnly' : 'sellOnly';
}

export function whoTrades({ trades, reserveUsd, complete, seed }: {
  trades: Trade[]; reserveUsd: number | null; complete: boolean; seed: string;
}): WhoTrades {
  const key = `${seed}|who`;
  if (!trades.length) {
    return {
      verdict: 'Not read', code: 'WHO_NONE', tone: 'none', groups: [], window: null, points: [], reserveUsd,
      text: [say('WHO_NONE', 'autopsy_strip', {}, key)].filter((line): line is string => !!line),
    };
  }
  const byWallet = new Map<string, { bought: number; sold: number; buys: number; sells: number }>();
  for (const trade of trades) {
    const row = byWallet.get(trade.wallet) ?? { bought: 0, sold: 0, buys: 0, sells: 0 };
    if (trade.kind === 'buy') { row.bought += trade.usd; row.buys++; } else { row.sold += trade.usd; row.sells++; }
    byWallet.set(trade.wallet, row);
  }
  const volume = trades.reduce((sum, trade) => sum + trade.usd, 0);
  const wallets = [...byWallet].map(([wallet, row]) => ({ wallet, ...row, group: groupOf(row, reserveUsd) }));
  const groups = (['entry', 'buyOnly', 'twoWay', 'sellOnly'] as const).map((group) => {
    const members = wallets.filter((row) => row.group === group);
    const usd = members.reduce((sum, row) => sum + row.bought + row.sold, 0);
    return { key: group, usd, share: volume > 0 ? usd / volume : 0, wallets: members.length };
  });
  const ranked = [...groups].sort((a, b) => b.usd - a.usd);
  const [lead, second] = ranked;
  const leads = lead.share >= m.strip.leadShare;
  const [verdict, tone] = leads ? verdictOf[lead.key] : ['Mixed' as const, 'neutral' as const];
  const times = trades.map((trade) => Date.parse(trade.at));
  const window = {
    from: new Date(Math.min(...times)).toISOString(), to: new Date(Math.max(...times)).toISOString(),
    trades: trades.length, wallets: byWallet.size, volumeUsd: volume, complete,
  };
  const entries = groups[0].wallets;
  const text = [
    leads
      ? say('WHO_LEAD', 'autopsy_strip', {
        lead_share: slot.pct(lead.share), volume: slot.usd(volume), from: slot.time(window.from), lead: slot.text(groupName[lead.key]),
        lead_wallets: slot.count(lead.wallets), wallets: slot.count(byWallet.size),
      }, key)
      : say('WHO_MIXED', 'autopsy_strip', {
        lead_min: slot.pct(m.strip.leadShare), volume: slot.usd(volume), from: slot.time(window.from),
        lead: slot.text(groupName[lead.key]), lead_share: slot.pct(lead.share), second: slot.text(groupName[second.key]), second_share: slot.pct(second.share),
      }, key),
    entries ? say('WHO_ENTRIES', 'autopsy_strip', { entries: slot.count(entries), entry_share: slot.pct(m.golden.entryShare), hold_conviction: slot.pct(m.golden.holdConviction) }, key) : null,
  ].filter((line): line is string => !!line);
  const points = [...wallets].sort((a, b) => (b.bought + b.sold) - (a.bought + a.sold)).slice(0, m.strip.mapWallets)
    .map((row) => ({ wallet: row.wallet, boughtUsd: row.bought, soldUsd: row.sold, trades: row.buys + row.sells, group: row.group }));
  return { verdict, code: leads ? 'WHO_LEAD' : 'WHO_MIXED', tone, text, groups, window, points, reserveUsd };
}

/**
 * What came next: every observed token's first reading in `state` against its reading `strip.outcomeHours` later, as
 * counted by `stateOutcomes` in store.ts. Below `confirmMin` tokens the count is withheld.
 */
export function stateOutcome({ state, pairs, self, seed, reserveUsd = null }: {
  state: State; reserveUsd?: number | null;
  /** Earlier state, later state and tokens counted, for every state. */
  pairs: { from: State; band?: ExitLevel; to: State; n: number; since: string | null }[] | null;
  /** This token's state about `strip.outcomeHours` before this observation. */
  self: State | null; seed: string;
}): StateOutcome {
  const key = `${seed}|outcome`;
  const hours = m.strip.outcomeHours;
  const to = Object.fromEntries(states.map((item) => [item, 0])) as Record<State, number>;
  const mine = (pairs ?? []).filter((pair) => pair.from === state);
  for (const pair of mine) to[pair.to] += pair.n;
  const n = mine.reduce((sum, pair) => sum + pair.n, 0);
  const since = mine.map((pair) => pair.since).filter((at): at is string => !!at).sort()[0] ?? null;
  const sum = (keep: (item: State) => boolean) => states.filter((item) => item !== state && keep(item)).reduce((total, item) => total + to[item], 0);
  const slots = {
    n: slot.count(n), state: slot.text(state), since: slot.time(since), hours: slot.count(hours), kept: slot.count(to[state]),
    quiet: slot.count(sum((item) => item === 'Dormant' || item === 'Unknown')), active: slot.count(sum((item) => aliveStates.has(item))),
    confirm_min: slot.count(m.confirmMin), self: slot.text(self),
  };
  const code = !pairs ? 'COV_NEXT_UNREAD' : !n ? 'COV_NEXT_PENDING' : n < m.confirmMin ? 'COV_NEXT_THIN' : state === 'Dormant' || state === 'Unknown' ? 'NEXT_WOKE' : 'NEXT_QUIET';
  const text = [
    say(code, 'autopsy_strip', slots, key),
    self ? say('NEXT_SELF', 'autopsy_strip', slots, key) : null,
  ].filter((line): line is string => !!line);
  // The depth band of this token now: the reference position against its reserve, as the four reads use it.
  const band = depthBand(reserveUsd);
  const banded = (pairs ?? []).filter((pair) => pair.from === state && pair.band === band);
  const bandN = banded.reduce((sum, pair) => sum + pair.n, 0);
  const depth = pairs && bandN >= m.confirmMin ? {
    band, n: bandN, kept: banded.filter((pair) => pair.to === state).reduce((sum, pair) => sum + pair.n, 0),
    faded: banded.filter((pair) => pair.to !== state && (pair.to === 'Dormant' || pair.to === 'Unknown')).reduce((sum, pair) => sum + pair.n, 0),
  } : null;
  if (depth) {
    const line = say('NEXT_DEPTH', 'autopsy_strip', { band: slot.text(band), probe_usd: slot.usd(m.positionProbeUsd), n: slot.count(depth.n), kept: slot.count(depth.kept), state: slot.text(state), quiet: slot.count(depth.faded) }, key);
    if (line) text.splice(1, 0, line);
  }
  return { state, hours, since, depth, n: n >= m.confirmMin ? n : 0, to: n >= m.confirmMin ? to : Object.fromEntries(states.map((item) => [item, 0])) as Record<State, number>, self, text };
}
