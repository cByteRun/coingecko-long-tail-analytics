import { api } from './api.js';
import { currentPage, modules, navigation } from './navigation.js';
import { icon, state, utc, safe } from './state.js';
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
const densityToggle = document.querySelector('#density-toggle');
const densityKey = 'alpha-desk-density';
let message = '';

function setDensity(density) {
  document.documentElement.dataset.density = density;
  densityToggle.setAttribute('aria-pressed', String(density === 'compact'));
}

try {
  if (localStorage.getItem(densityKey) === 'compact') setDensity('compact');
} catch {
  // The density control still works for this session when storage is unavailable.
}

densityToggle.addEventListener('click', () => {
  const density = document.documentElement.dataset.density === 'compact' ? 'standard' : 'compact';
  setDensity(density);
  try {
    localStorage.setItem(densityKey, density);
  } catch {
    // Preserve the current in-memory selection.
  }
});

function title(heading, description, action = '') {
  const page = currentPage();
  const glyph = modules[page]?.[1] ?? 'image';
  const art = page === 'report' ? 'media' : page;
  return `<header class="page-title page-hero"><img class="page-hero-art" src="/illustrations/${art}.webp" alt="" width="780" height="240" draggable="false">
    <div class="module-heading"><span class="title-icon">${icon(glyph)}</span>
      <div><h1>${heading}</h1><p>${description}</p></div></div>${action}</header>`;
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
  if (snapshot) {
    const time = utc(snapshot.asOf);
    const full = (old ? 'Saved · ' : 'Snapshot · ') + time;
    status.title = full;
    status.innerHTML = `<span class="snapshot-full">${full}</span><span class="snapshot-compact" aria-hidden="true">${time.slice(11)}</span>`;
  } else {
    status.removeAttribute('title');
    status.textContent = state.loading ? 'Loading snapshot' : 'No market snapshot';
  }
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
  refresh.setAttribute('aria-busy', 'true');
  refresh.querySelector('span').textContent = 'Refreshing…';
  try {
    await api('/pools/refresh', { method: 'POST' });
    state.market = await api('/market');
    state.pool = state.market?.pools.find((pool) => pool.address === state.pool?.address) ?? state.market?.pools[0];
    message = '';
  } catch (error) { message = error.message + (state.market ? ' Showing the saved market snapshot.' : ''); }
  finally {
    refresh.disabled = false;
    refresh.removeAttribute('aria-busy');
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
