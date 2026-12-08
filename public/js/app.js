import { api } from './api.js';
import { currentPage, navigation } from './navigation.js';
import { state, utc, safe } from './state.js';
import { radar } from './dex-scanner.js';
import { clearCharts } from './charts.js';
import { overview } from './overview.js';
import { narratives } from './narratives.js';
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

function render() {
  clearCharts();
  const page = currentPage();
  main.closest('.shell').dataset.page = page;
  navigation(page);
  refresh.hidden = page === 'report';
  status.hidden = page === 'report';
  const snapshot = state.market;
  document.querySelector('#top-recap').hidden = page !== 'overview' || !snapshot?.pools.length;
  const old = snapshot && Date.now() - Date.parse(snapshot.asOf) > 3600000;
  status.toggleAttribute('data-stale', Boolean(old || !snapshot));
  status.textContent = snapshot ? (old ? 'Saved · ' : 'Snapshot · ') + utc(snapshot.asOf) : state.loading ? 'Loading snapshot' : 'No market snapshot';
  const pools = snapshot?.pools ?? [];
  const select = (pool) => { state.pool = pool; };
  if (page === 'report') { void published(main, title); return; }
  if (page === 'overview') overview(main, snapshot);
  if (page === 'narratives') narratives(main, title, render);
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
window.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && currentPage() === 'overview') {
    event.preventDefault();
    document.querySelector('#market-search').focus();
  }
});
render();
if (currentPage() !== 'report') {
  api('/market').then((market) => { state.market = market; }).catch((error) => { message = error.message; })
    .finally(() => { state.loading = false; render(); });
}
