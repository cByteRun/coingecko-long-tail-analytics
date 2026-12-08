import { api } from './api.js';
import { currentPage, navigation } from './navigation.js';
import { state, usd, numeral, percent, signed, sign, utc, safe, empty, panel, table } from './state.js';
import { radar } from './dex-scanner.js';
import { clearCharts } from './charts.js';
import { overview } from './overview.js';
import { sectorMap, rotationChart } from './heatmap.js';
import { intelligence } from './holders.js';
import { wallet } from './wallet.js';
import { media, published } from './media.js';

const main = document.querySelector('#main');
const refresh = document.querySelector('#refresh');
const status = document.querySelector('#snapshot-status');
let message = '';

function title(heading, description, action = '') {
  return `<div class="page-title"><div><h1>${heading}</h1><p>${description}</p></div>${action}</div>`;
}

function narratives(sectors) {
  const comparison = state.market?.comparison;
  const selected = sectors.find((row) => row.name === state.sector);
  const classified = state.market?.categoryStatus;
  const links = '<a class="button" id="sector-radar" href="#dex">Open DEX Radar</a> <a class="button" href="#media">Create recap</a>';
  main.innerHTML = title('Narrative Pulse', 'Follow changes in each sector’s share of sampled Solana DEX activity.') +
    `<div class="chart-grid">
      ${panel('Sector heatmap', '<div class="chart chart-tall" id="narrative-map"></div>', 'Click a sector to see its pools')}
      ${panel('Market rotation', '<div class="chart chart-tall" id="market-rotation"></div>',
        comparison?.previousAsOf ? comparison.matched + ' matched pools · previous ' + utc(comparison.previousAsOf)
          : 'Change in volume share · percentage points')}
    </div>
    ${panel('Sector breakdown', sectors.length ? table(['Sector', 'Pools', '24h volume', 'Sample share', 'Rotation'], sectors.map((row) =>
      `<tr data-selected="${row === selected}"><td><button data-sector="${safe(row.name)}">${safe(row.name)}</button></td>
      <td class="num">${numeral(row.poolCount)}</td><td class="num">${usd(row.volume)}</td>
      <td class="num">${percent(row.share)}</td><td class="num ${sign(row.delta)}">${signed(row.delta, ' pp')}</td></tr>`).join('')) : empty('Load a market snapshot to see the sector sample.'),
      'CoinGecko category membership by Solana mint' + (classified === 'available' ? '' : ' · Limited classification coverage'), selected ? links : '')}
    ${selected ? `<div class="stack" style="margin-top:14px">${panel(safe(selected.name) + ' · pool contributions',
      selected.drivers.length ? table(['Pool', 'Contribution to sector change'], selected.drivers.map((row) =>
        `<tr><td>${safe(row.name)}</td><td class="num ${sign(row.delta)}">${signed(row.delta, ' pp')}</td></tr>`).join(''))
        : empty('No matched prior observation for this sector.'))}</div>` : ''}`;
  const select = (sector) => {
    state.sector = state.sector === sector ? '' : sector;
    render();
  };
  for (const button of main.querySelectorAll('[data-sector]')) button.onclick = () => select(button.dataset.sector);
  const radarLink = main.querySelector('#sector-radar');
  if (radarLink) radarLink.onclick = () => { state.mode = 'scanner'; };
  sectorMap(main.querySelector('#narrative-map'), sectors, select);
  rotationChart(main.querySelector('#market-rotation'), sectors);
}

function render() {
  clearCharts();
  const page = currentPage();
  main.closest('.shell').dataset.page = page;
  navigation(page);
  refresh.hidden = page === 'report';
  const snapshot = state.market;
  const old = snapshot && Date.now() - Date.parse(snapshot.asOf) > 3600000;
  status.toggleAttribute('data-stale', Boolean(old || !snapshot));
  status.textContent = snapshot ? (old ? 'Saved · ' : 'Snapshot · ') + utc(snapshot.asOf) : state.loading ? 'Loading snapshot' : 'No market snapshot';
  const pools = snapshot?.pools ?? [];
  const select = (pool) => { state.pool = pool; };
  if (page === 'report') { void published(main, title); return; }
  if (page === 'overview') overview(main, snapshot);
  if (page === 'narratives') narratives(snapshot?.sectors ?? []);
  if (page === 'dex') radar(main, pools.filter((pool) => !state.sector || pool.sector === state.sector), select, title);
  if (page === 'intelligence') intelligence(main, title);
  if (page === 'wallet') wallet(main, title);
  if (page === 'media') media(main, title);
  if (message || (!snapshot && !state.loading)) {
    main.insertAdjacentHTML('afterbegin', `<div role="status" class="banner">${safe(message || 'Load a CoinGecko market snapshot with Refresh data.')}</div>`);
  }
  if (page === 'dex' && state.sector) {
    const filter = document.createElement('button');
    filter.className = 'button';
    filter.textContent = state.sector + ' ×';
    filter.onclick = () => { state.sector = ''; render(); };
    main.querySelector('.page-title').append(filter);
  }
}

refresh.onclick = async () => {
  refresh.disabled = true;
  refresh.querySelector('span').textContent = 'Refreshing…';
  try {
    await api('/pools/refresh', { method: 'POST' });
    state.market = await api('/market');
    state.pool = state.market?.pools.find((pool) => pool.address === state.pool?.address) ?? state.market?.pools[0];
    message = '';
  } catch (error) { message = error.message + (state.market ? ' Showing the saved market snapshot.' : ''); }
  finally {
    refresh.disabled = false;
    refresh.querySelector('span').textContent = 'Refresh data';
    render();
  }
};
window.addEventListener('hashchange', () => { render(); main.focus({ preventScroll: true }); });
render();
if (currentPage() !== 'report') {
  api('/market').then((market) => { state.market = market; }).catch((error) => { message = error.message; })
    .finally(() => { state.loading = false; render(); });
}
