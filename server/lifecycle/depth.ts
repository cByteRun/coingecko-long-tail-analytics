import { methodology as m } from '../../shared/methodology.ts';
import { depthBand } from '../../shared/regime.ts';
import type { CategoryMap, ExitLevel, PoolDepth, State, TokenRow } from '../../shared/types.ts';
import { say, slot } from '../copy/render.ts';

/**
 * Token Autopsy pool depth and category map, docs/METHODOLOGY.md#depth-and-category. Where the token came from and how
 * deep the pools it trades in are, then where that depth sits among tokens of its category. Text and charts only.
 */

const level = (share: number | null): ExitLevel => share == null ? 'Unknown' : share <= m.exit.high ? 'High' : share <= m.exit.medium ? 'Medium' : 'Low';

export function poolDepth({ token, pools, holderUsd, seed }: {
  token: Pick<TokenRow, 'launchpad' | 'dex' | 'pool' | 'metrics'>;
  pools: { pool: string; dex: string; main: boolean; reserveUsd: number | null }[];
  holderUsd: number | null; seed: string;
}): PoolDepth {
  const read = pools.filter((pool): pool is typeof pool & { reserveUsd: number } => pool.reserveUsd != null && pool.reserveUsd > 0);
  const main = read.find((pool) => pool.main);
  const mainReserve = main?.reserveUsd ?? (token.metrics.reserveUsd && token.metrics.reserveUsd > 0 ? token.metrics.reserveUsd : null);
  const list = read.length ? read : mainReserve ? [{ pool: token.pool, dex: token.dex, main: true, reserveUsd: mainReserve }] : [];
  const allReserve = list.length ? list.reduce((sum, pool) => sum + pool.reserveUsd, 0) : null;
  const ladder = m.depthMap.ladderUsd.map((usd) => {
    const share = mainReserve ? usd / mainReserve : null;
    return { usd, share, level: level(share) };
  });
  const bands = mainReserve ? { highUsd: mainReserve * m.exit.high, mediumUsd: mainReserve * m.exit.medium } : null;
  const key = `${seed}|depth`;
  const dex = main?.dex ?? token.dex;
  const text = !mainReserve || !bands ? [say('COV_DEPTH_NONE', 'autopsy_strip', {}, key)] : [
    list.length > 1
      ? say('DEPTH_POOLS', 'autopsy_strip', {
        launchpad: slot.text(token.launchpad), dex: slot.text(dex), reserve: slot.usd(mainReserve), main_share: slot.pct(mainReserve / allReserve!),
        all_reserve: slot.usd(allReserve), pools: slot.count(list.length),
      }, key)
      : say('DEPTH_POOL', 'autopsy_strip', { launchpad: slot.text(token.launchpad), dex: slot.text(dex), reserve: slot.usd(mainReserve) }, key),
    say('DEPTH_BANDS', 'autopsy_strip', { high_usd: slot.usd(bands.highUsd), medium_usd: slot.usd(bands.mediumUsd), high: slot.pct(m.exit.high), medium: slot.pct(m.exit.medium) }, key),
  ];
  return {
    launchpad: token.launchpad, dex,
    pools: list.sort((a, b) => b.reserveUsd - a.reserveUsd).map(({ pool, dex: venue, main: isMain, reserveUsd }) => ({ pool, dex: venue, main: isMain, reserveUsd })),
    mainReserve, allReserve, ladder, bands, holderUsd, text: text.filter((line): line is string => !!line),
  };
}

const active = (state: State) => state === 'Golden' || state === 'Alive' || state === 'Reviving';

export function categoryMap({ token, rows, seed }: {
  token: Pick<TokenRow, 'mint' | 'sector' | 'launchpad' | 'metrics'>;
  rows: Pick<TokenRow, 'mint' | 'symbol' | 'image' | 'state' | 'sector' | 'launchpad' | 'metrics'>[];
  seed: string;
}): CategoryMap {
  const deep = (row: Pick<TokenRow, 'metrics'>) => (row.metrics.reserveUsd ?? 0) > 0;
  // Token depth may enrich the selected row's category before the snapshot dataset is refreshed.
  const universe = rows.map((row) => row.mint === token.mint ? { ...row, sector: token.sector, launchpad: token.launchpad } : row);
  // Sector first; a token without a sector, or a sector too thin to compare, is read against its launchpad's tokens.
  const bySector = token.sector !== 'Unclassified' ? universe.filter((row) => row.sector === token.sector && deep(row)) : [];
  const key: CategoryMap['key'] = bySector.length >= m.confirmMin ? 'sector' : 'launchpad';
  const name = key === 'sector' ? token.sector : token.launchpad;
  const peers = key === 'sector' ? bySector : universe.filter((row) => row.launchpad === token.launchpad && deep(row));
  const reserve = token.metrics.reserveUsd;
  const rank = reserve && reserve > 0 ? peers.filter((row) => row.mint !== token.mint && row.metrics.reserveUsd! > reserve).length + 1 : null;
  const bands = (['High', 'Medium', 'Low'] as ExitLevel[]).map((band) => {
    const inBand = peers.filter((row) => depthBand(row.metrics.reserveUsd) === band);
    return { band, n: inBand.length, active: inBand.filter((row) => active(row.state)).length };
  });
  const plotted = [...peers].sort((a, b) => (b.metrics.volume.h24 ?? 0) - (a.metrics.volume.h24 ?? 0)).slice(0, m.depthMap.peerTokens);
  if (!plotted.some((row) => row.mint === token.mint)) {
    const self = peers.find((row) => row.mint === token.mint);
    if (self) plotted.push(self);
  }
  const points = plotted.map((row) => ({
    mint: row.mint, symbol: row.symbol, image: row.mint === token.mint ? row.image : null, state: row.state,
    reserveUsd: row.metrics.reserveUsd!, volumeUsd: row.metrics.volume.h24 ?? 0, wallets: row.metrics.wallets.h24 ?? null, self: row.mint === token.mint,
  }));
  const seedKey = `${seed}|category`;
  const text: (string | null)[] = [];
  if (peers.length < m.confirmMin) {
    text.push(say('COV_PEER_THIN', 'autopsy_strip', { n: slot.count(peers.length), category: slot.text(name), confirm_min: slot.count(m.confirmMin) }, seedKey));
  } else {
    if (rank) text.push(say('PEER_RANK', 'autopsy_strip', { n: slot.count(peers.length), category: slot.text(name), deeper: slot.count(rank - 1) }, seedKey));
    const own = depthBand(reserve);
    const mine = bands.find((band) => band.band === own);
    const other = bands.find((band) => band.band === (own === 'High' ? 'Low' : 'High'));
    if (mine && mine.n >= m.confirmMin) {
      const both = other && other.n >= m.confirmMin;
      text.push(say(both ? 'PEER_BAND' : 'PEER_BAND_ONE', 'autopsy_strip', {
        band: slot.text(own), probe_usd: slot.usd(m.positionProbeUsd), category: slot.text(name), active: slot.count(mine.active), band_n: slot.count(mine.n),
        ...(both ? { other_band: slot.text(other!.band), other_active: slot.count(other!.active), other_n: slot.count(other!.n) } : {}),
      }, seedKey));
    }
  }
  return { key, name, n: peers.length, rank, points, bands, text: text.filter((line): line is string => !!line) };
}
