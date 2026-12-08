import { sectorMap, rotationChart } from './heatmap.js';
import { state, usd, numeral, percent, signed, sign, utc, safe, empty, panel, table, source, metricStrip, poolIdentity } from './state.js';

function contributionDetails(sector, pools) {
  if (sector.drivers.length) {
    return table(['Pool', 'Prior 24h volume', 'Latest 24h volume', 'Contribution', 'Source'], sector.drivers.map((pool) =>
      `<tr><td><button data-narrative-pool="${safe(pool.address)}">${poolIdentity(pool)}</button></td>
      <td class="num">${usd(pool.previousVolume)}</td><td class="num">${usd(pool.volume)}</td>
      <td class="num ${sign(pool.delta)}">${signed(pool.delta, ' pp')}</td><td>${source(pool.address)}</td></tr>`).join(''));
  }
  const ranked = [...pools].sort((a, b) => (b.volumeUsd.h24 ?? -1) - (a.volumeUsd.h24 ?? -1));
  return `<div class="context-note">A comparable prior snapshot is needed to measure contribution to rotation.</div>` +
    table(['Pool', '24h volume', 'Reserve', 'Source'], ranked.map((pool) =>
      `<tr><td><button data-narrative-pool="${safe(pool.address)}">${poolIdentity(pool)}</button></td>
      <td class="num">${usd(pool.volumeUsd.h24)}</td><td class="num">${usd(pool.reserveUsd)}</td><td>${source(pool.address)}</td></tr>`).join(''));
}

function assetContext(context) {
  if (!context || !Object.keys(context.sectors).length) return '';
  return panel('Tracked Solana assets', table(
    ['Sector', 'Tracked assets', 'Global token market cap', 'Advancing / declining · 24h'],
    Object.entries(context.sectors).map(([name, row]) => `<tr><td>${safe(name)}</td><td class="num">${row.assetCount}</td>
      <td class="num">${usd(row.marketCap)} <small class="muted">${row.capCount}/${row.assetCount}</small></td>
      <td class="num"><span class="up">${row.up}</span> / <span class="down">${row.down}</span>
      <small class="muted">${row.moveCount}/${row.assetCount} priced moves</small></td></tr>`).join('')),
    'CoinGecko category members matched to Solana mints',
    '<a class="inline-action" href="https://www.coingecko.com/en/categories/solana-ecosystem" target="_blank" rel="noopener noreferrer">Category source ↗</a>') +
    `<div class="proof module-proof">Market caps cover all markets for each tracked token. Observed ${utc(context.observedAt)}.</div>`;
}

export function narratives(main, title, render) {
  const snapshot = state.market;
  const sectors = snapshot?.sectors ?? [];
  const pools = snapshot?.pools ?? [];
  const comparison = snapshot?.comparison;
  const known = sectors.filter((sector) => sector.name !== 'Unclassified');
  const selected = sectors.find((row) => row.name === state.sector)
    ?? [...known].sort((a, b) => (b.delta ?? -Infinity) - (a.delta ?? -Infinity))[0] ?? sectors[0];
  const classified = sectors.reduce((total, sector) => total + (sector.name === 'Unclassified' ? 0 : sector.poolCount), 0);
  const focus = selected ? metricStrip([
    ['Selected sector', safe(selected.name), numeral(selected.poolCount) + ' pools in sample'],
    ['24h DEX volume', usd(selected.volume), percent(selected.share) + ' of sampled volume'],
    ['Share change', signed(selected.delta, ' pp'), Number.isFinite(selected.delta)
      ? percent(selected.previousShare) + ' → ' + percent(selected.currentShare) + ' on matched pools'
      : 'Comparable observation pending', sign(selected.delta)],
    ['Classification coverage', classified + ' / ' + pools.length, 'Pools assigned by base mint'],
  ]) : '';

  main.innerHTML = title('Narrative Pulse', 'Follow shifts in Solana DEX turnover and inspect the pools behind each move.') +
    `<div class="module-stack">
      ${focus}
      <div class="module-grid module-grid-balanced">
        ${panel('Where volume traded', '<div class="chart module-chart" id="narrative-map"></div>', 'Current Solana DEX sample · select a sector')}
        ${panel('Market rotation', '<div class="chart module-chart" id="market-rotation"></div>',
          comparison?.previousAsOf ? comparison.matched + ' matched · ' + comparison.excluded + ' excluded · prior ' + utc(comparison.previousAsOf)
            : '24h volume share · comparable observation pending')}
      </div>
      ${panel('Sector comparison', sectors.length ? table(['Sector', 'Pools', '24h volume', 'Reserves', 'Sample share', 'Rotation'],
        sectors.map((row) => `<tr data-selected="${row === selected}"><td><button data-sector="${safe(row.name)}">${safe(row.name)}</button></td>
        <td class="num">${numeral(row.poolCount)}</td><td class="num">${usd(row.volume)}</td><td class="num">${usd(row.reserve)}</td>
        <td class="num">${percent(row.share)}</td><td class="num ${sign(row.delta)}">${signed(row.delta, ' pp')}</td></tr>`).join(''))
        : empty('Refresh data to collect a Solana market sample.'), 'Snapshot ' + utc(snapshot?.asOf))}
      ${selected ? panel(safe(selected.name) + ' · pool evidence',
        contributionDetails(selected, pools.filter((pool) => pool.sector === selected.name)),
        'Pool addresses and values for verification',
        '<div class="toolbar"><a class="button" id="sector-radar" href="#dex">Open radar</a><a class="button button-primary" id="sector-recap" href="#media">Create recap</a></div>') : ''}
      ${assetContext(snapshot?.sectorContext)}
    </div>`;

  const select = (sector) => { state.sector = sector; render(); };
  for (const button of main.querySelectorAll('[data-sector]')) button.onclick = () => select(button.dataset.sector);
  for (const button of main.querySelectorAll('[data-narrative-pool]')) {
    button.onclick = () => {
      state.pool = pools.find((pool) => pool.address === button.dataset.narrativePool);
      state.sector = selected.name;
      state.mode = 'scanner';
      location.hash = 'dex';
    };
  }
  main.querySelector('#sector-radar')?.addEventListener('click', () => { state.sector = selected.name; state.mode = 'scanner'; });
  main.querySelector('#sector-recap')?.addEventListener('click', () => { state.sector = selected.name; });
  sectorMap(main.querySelector('#narrative-map'), sectors, select);
  rotationChart(main.querySelector('#market-rotation'), sectors);
}
