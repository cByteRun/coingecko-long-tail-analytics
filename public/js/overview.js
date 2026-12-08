import { scanner, poolChart } from './dex-scanner.js';
import { unmountChart } from './charts.js';
import { basketChart, marketMap, sectorMap } from './heatmap.js';
import { tokenTable, toggleFavorite } from './overview-markets.js';
import { state, usd, percent, signed, sign, utc, safe, icon, source } from './state.js';

const view = {
  hours: 168, metric: 'volume', scaled: true, charts: true, map: 'tokens', tab: 'tokens', search: '',
  favorites: false, group: '', direction: '', sort: { key: 'cap', desc: true },
};
const button = (label, attr, active, glyph = '') => `<button type="button" ${attr} aria-pressed="${active}" class="button button-chip">${glyph ? icon(glyph) : ''}${label}</button>`;
const expand = (target) => `<button class="button button-chip button-icon" data-expand="${target}" aria-label="Expand chart" title="Expand chart">${icon('maximize-2')}</button>`;

export function overview(main, snapshot) {
  const pools = snapshot?.pools ?? [], sectors = snapshot?.sectors ?? [];
  const feed = snapshot?.tokenMarkets, tokens = feed?.tokens ?? [];
  const total = pools.map((p) => p.volumeUsd.h24).filter(Number.isFinite);
  const sector = [...sectors].filter((s) => s.name !== 'Unclassified' && s.volume > 0)
    .sort((a, b) => Math.abs(b.delta ?? 0) - Math.abs(a.delta ?? 0))[0];
  const rotation = Number.isFinite(sector?.delta);
  const sol = tokens.find((token) => token.id === 'solana');
  const tokenView = () => view.tab === 'tokens' && (tokens.length || !pools.length);
  const search = document.querySelector('#market-search');
  search.value = view.search;
  main.innerHTML = `<div class="overview">
    <div class="page-title desk-summary"><div class="desk-context"><h1>Market overview</h1><span class="tag network-tag"><img class="network-icon" src="/tokens/solana.png" alt="">Solana</span></div>
      <label class="switch"><input type="checkbox" id="show-charts" ${view.charts ? 'checked' : ''}> Market charts</label></div>
    <div class="desk-highlights">
      <section class="metric highlight" data-highlight="price">
        <h2 class="metric-label"><span class="highlight-icon">${icon('activity')}</span> SOL price</h2>
        <div class="highlight-values"><strong class="metric-value">${usd(sol?.price, false)}</strong>
          ${Number.isFinite(sol?.change) ? `<span class="delta ${sign(sol.change)}">${signed(sol.change)}</span>` : ''}</div>
        <small>CoinGecko · 24h change</small>
      </section>
      <section class="metric highlight" data-highlight="volume">
        <h2 class="metric-label"><span class="highlight-icon">${icon('chart-no-axes-column-increasing')}</span> DEX volume · 24h</h2>
        <div class="highlight-values"><strong class="metric-value">${usd(total.length ? total.reduce((sum, value) => sum + value) : null)}</strong></div>
        <small>${total.length ? total.length + ' Solana pools with volume data' : 'Awaiting pool data'}</small>
      </section>
      <section class="metric highlight" data-highlight="sector">
        <h2 class="metric-label"><span class="highlight-icon">${icon('layers')}</span> ${rotation ? 'Largest sector shift' : 'Leading classified sector'}</h2>
        <div class="highlight-values"><strong class="metric-value">${safe(sector?.name ?? '—')}</strong>
          ${sector ? `<span class="delta ${rotation ? sign(sector.delta) : ''}">${rotation ? signed(sector.delta, ' pp') : percent(sector.share)}</span>` : ''}</div>
        ${sector ? '<button type="button" class="highlight-link" data-pulse>Open Narrative Pulse ' + icon('arrow-up-right') + '</button>'
          : '<small>Awaiting sector data</small>'}
      </section>
    </div>
    <div class="desk-charts" ${view.charts ? '' : 'hidden'}>
      <section class="panel desk-chart" id="basket-panel"><header><div><h2>Sector performance</h2>
        <small>Equal-weight token baskets · USD</small></div><div class="chart-tools"><div class="control-group" id="periods"></div>${expand('basket-panel')}</div></header>
        <div class="desk-plot" id="basket-chart" role="img" aria-label="Relative returns of tracked Solana token baskets"></div></section>
      <section class="panel desk-chart" id="map-panel"><header><div><h2 id="map-title">Ecosystem heatmap</h2><small id="map-note"></small></div>
        <div class="chart-tools"><label class="switch"><input id="scale-map" type="checkbox" ${view.scaled ? 'checked' : ''}> Scaled</label>
        <div class="control-group" id="map-metrics"></div>${expand('map-panel')}</div></header><div class="desk-plot" id="market-map"></div></section>
    </div>
    <section class="panel desk-board"><header class="board-head"><div class="control-group desk-tabs" id="market-tabs"></div><div id="desk-filters" class="desk-filters"></div></header>
      <div id="market-results"></div>
    </section>
    <div class="moving-strip" aria-label="Top 24 hour token movers"></div>
    <section id="desk-detail" hidden></section>
    <div class="desk-proof"><span>CoinGecko · Global quotes for Solana assets · ${feed ? utc(feed.observedAt) : 'unavailable'}</span>
      <span>Pool sample · ${snapshot ? utc(snapshot.asOf) : 'no snapshot'}</span></div>
  </div>`;
  const $ = (selector) => main.querySelector(selector);
  const oldSnapshot = !tokens.length && pools.length;
  const isSectorMap = () => view.map === 'sectors' || oldSnapshot;
  function drawCharts() {
    if (!view.charts) return;
    const chart = $('#basket-chart'), map = $('#market-map');
    for (const node of [chart, map]) { unmountChart(node); node.replaceChildren(); }
    $('#periods').innerHTML = [24, 72, 168].map((h) => button(h / 24 + 'D', 'data-hours="' + h + '"' + (tokens.length ? '' : ' disabled'), view.hours === h)).join('');
    basketChart(chart, tokens, view.hours);
    const isSector = isSectorMap();
    $('#map-note').textContent = isSector ? 'Solana DEX pool volume share · select a sector'
      : (view.metric === 'cap' ? 'Global market cap' : 'Global 24h volume') + ' · color by 24h return';
    $('#map-metrics').innerHTML = [['volume', 'Volume'], ['cap', 'Mkt cap'], ['sectors', 'Sectors']].map(([id, name]) =>
      button(name, 'data-map="' + id + '"' + (oldSnapshot && id !== 'sectors' ? ' disabled' : ''), isSector ? id === 'sectors' : view.metric === id)).join('');
    $('#scale-map').disabled = Boolean(isSector);
    if (isSector) sectorMap(map, sectors, openSector);
    else marketMap(map, tokens, view.metric, view.scaled, focusToken);
  }
  function openSector(name) { state.sector = name; location.hash = 'narratives'; }
  function focusToken(token) {
    Object.assign(view, { tab: 'tokens', search: token.symbol, group: '', direction: '', favorites: false });
    search.value = view.search; drawBoard();
    $('#market-results').scrollIntoView({ block: 'nearest' });
  }
  function showPool(pool) {
    state.pool = pool;
    const detail = $('#desk-detail');
    const prior = detail.querySelector('[data-candles]');
    if (prior) unmountChart(prior);
    detail.hidden = false;
    detail.innerHTML = `<div class="detail-heading"><h2>Pool inspection</h2><div class="toolbar">
      ${pool.mint ? '<a class="button" href="#intelligence">Risk &amp; holders</a>' : ''}
      <a class="button" href="#dex" data-radar>Open radar</a>${source(pool.address)}</div></div><div data-pool-chart></div>`;
    poolChart(detail.querySelector('[data-pool-chart]'), pool);
    detail.scrollIntoView({ block: 'nearest' });
  }
  function drawBoard() {
    const quotes = tokenView(), result = $('#market-results');
    const detail = $('#desk-detail');
    if (!detail.hidden) { const node = detail.querySelector('[data-candles]'); if (node) unmountChart(node); detail.replaceChildren(); detail.hidden = true; }
    $('#market-tabs').innerHTML = button('Token markets', 'data-tab="tokens"' + (oldSnapshot ? ' disabled' : ''), Boolean(quotes), 'chart-line') +
      button('DEX pools', 'data-tab="pools"', !quotes, 'layers');
    const filters = $('#desk-filters');
    filters.hidden = !quotes;
    if (!quotes) {
      result.innerHTML = '<div data-scanner></div>';
      scanner(result.firstElementChild, pools, showPool);
      const poolSearch = result.querySelector('input[type=search]');
      poolSearch.hidden = true;
      poolSearch.value = view.search;
      poolSearch.dispatchEvent(new Event('input'));
      return;
    }
    filters.innerHTML = button('Favorites', 'data-favorites', view.favorites, 'star') +
      button('Gainers', 'data-direction="up"', view.direction === 'up', 'trending-up') +
      button('Decliners', 'data-direction="down"', view.direction === 'down', 'trending-down') +
      '<select aria-label="Filter token group"><option value="">All groups</option>' +
      [...new Set(tokens.map((t) => t.group))].sort().map((g) => '<option ' + (view.group === g ? 'selected' : '') + '>' + safe(g) + '</option>').join('') +
      '</select><span class="desk-count">' + tokens.length + ' Solana assets · Global quotes in USD</span>';
    tokenTable(result, tokens, view, view.search);
  }
  const movers = [...tokens].filter((t) => Number.isFinite(t.change)).sort((a,b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 10);
  $('.moving-strip').innerHTML = '<strong>' + icon('activity') + ' 24h movers</strong><div>' + movers.map((t) =>
    `<button data-mover="${safe(t.id)}">${safe(t.symbol)}<b class="${sign(t.change)}">${signed(t.change)}</b></button>`).join('') +
    (movers.length ? '' : '<small>Awaiting token markets</small>') + '</div>';
  function closeExpanded() {
    const panel = main.querySelector('.desk-expanded');
    if (!panel) return;
    panel.classList.remove('desk-expanded');
    const control = panel.querySelector('[data-expand]');
    control.setAttribute('aria-label', 'Expand chart'); control.focus();
  }
  main.querySelector('.overview').onkeydown = (event) => { if (event.key === 'Escape') closeExpanded(); };
  main.querySelector('.overview').onclick = (event) => {
    const b = event.target.closest('button,a');
    if (!b) return;
    const d = b.dataset;
    if (d.hours) { view.hours = Number(d.hours); drawCharts(); }
    if (d.map) { view.map = d.map === 'sectors' ? 'sectors' : 'tokens'; if (d.map !== 'sectors') view.metric = d.map; drawCharts(); }
    if (d.expand) {
      const panel = $('#' + d.expand);
      if (panel.classList.contains('desk-expanded')) closeExpanded();
      else { panel.classList.add('desk-expanded'); b.setAttribute('aria-label', 'Close expanded chart'); }
    }
    if ('pulse' in d && sector) openSector(sector.name);
    if ('radar' in d) { state.sector = ''; state.mode = 'scanner'; }
    if (d.mover) focusToken(tokens.find((t) => t.id === d.mover));
    if (d.tab) { view.tab = d.tab; view.search = search.value = ''; drawBoard(); }
    if ('favorites' in d) { view.favorites = !view.favorites; drawBoard(); }
    if (d.direction) { view.direction = view.direction === d.direction ? '' : d.direction; drawBoard(); }
    if (d.group) { view.group = d.group; drawBoard(); }
    if (d.fav) { toggleFavorite(d.fav); tokenTable($('#market-results'), tokens, view, view.search); }
    if (d.order) {
      view.sort = { key: d.order, desc: view.sort.key === d.order ? !view.sort.desc : !['symbol','name','group'].includes(d.order) };
      tokenTable($('#market-results'), tokens, view, view.search);
    }
  };
  $('#desk-filters').onchange = (event) => { view.group = event.target.value; drawBoard(); };
  $('#scale-map').onchange = (event) => { view.scaled = event.target.checked; drawCharts(); };
  $('#show-charts').onchange = (event) => { view.charts = event.target.checked; $('.desk-charts').hidden = !view.charts; drawCharts(); };
  search.oninput = () => {
    view.search = search.value;
    if (tokenView()) tokenTable($('#market-results'), tokens, view, view.search);
    else { const input = $('#market-results input[type=search]'); input.value = view.search; input.dispatchEvent(new Event('input')); }
  };
  document.querySelector('#top-recap').onclick = () => { state.sector = sector?.name ?? ''; };
  drawCharts(); drawBoard();
}
