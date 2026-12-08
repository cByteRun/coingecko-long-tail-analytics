import { createTable, getCoreRowModel, getFilteredRowModel, getSortedRowModel, getPaginationRowModel } from '@tanstack/table-core';
import { api } from './api.js';
import { candleChart, unmountChart } from './charts.js';
import { state, usd, numeral, percent, signed, sign, safe, source, short, utc, icon, empty, chartEmpty, panel, detail, table, metricStrip } from './state.js';

const modes = { scanner: 'Advanced scanner', trending: 'Trending pools', new: 'New launches' };
const intervals = ['15m', '1h', '4h', '1d'];
let tableSettings = { sorting: [{ id: 'volume', desc: true }], globalFilter: '', pagination: { pageIndex: 0, pageSize: 8 }, rowSelection: {} };

export const poolTitle = (pool) => safe(pool.name || short(pool.address));

function poolButton(pool, showDex = false) {
  const name = pool.name || short(pool.address);
  const address = safe(short(pool.address));
  const sublabel = showDex && pool.dexId ? safe(pool.dexId) + ' · ' + address : address;
  return `<button data-pool="${safe(pool.address)}" class="pool-name" aria-pressed="${state.pool?.address === pool.address}">
    <span class="pool-mark" aria-hidden="true">${safe(name.slice(0, 2).toUpperCase())}</span>
    <span><span class="pool-label">${safe(name)}</span><small class="num">${sublabel}</small></span></button>`;
}

const columns = [
  { id: 'pair', header: 'Pair / pool', accessorKey: 'name', display: (_value, pool, showDex) => poolButton(pool, showDex) },
  { id: 'dex', header: 'DEX', accessorKey: 'dexId', display: (value) => safe(value ?? '—') },
  { id: 'sector', header: 'Sector', accessorKey: 'sector', display: (value) => safe(value ?? 'Unclassified') },
  { id: 'created', header: 'Created · UTC', accessorKey: 'createdAt', display: (value) => value ? utc(value).replace(' UTC', '') : '—' },
  { id: 'price', header: 'Price', accessorKey: 'baseTokenPriceUsd', display: (value) => usd(value, false) },
  { id: 'change', header: '24h change', accessorFn: (pool) => pool.priceChangePct.h24, display: (value) => `<span class="delta ${sign(value)}">${signed(value)}</span>` },
  { id: 'volume', header: '24h volume', accessorFn: (pool) => pool.volumeUsd.h24, display: usd },
  { id: 'liquidity', header: 'Liquidity', accessorKey: 'reserveUsd', display: usd },
  { id: 'turnover', header: 'Vol / reserve', accessorFn: (pool) =>
    Number.isFinite(pool.volumeUsd.h24) && pool.reserveUsd > 0 ? pool.volumeUsd.h24 / pool.reserveUsd : null,
    display: (value) => Number.isFinite(value) ? (value > 0 && value < .001 ? '&lt;0.001' : numeral(value)) + '×' : '—' },
  { id: 'buys', header: 'Buys / sells', accessorFn: (pool) => pool.trades24h.buys, display: (value, pool) =>
    `<span class="up">${numeral(value)}</span> / <span class="down">${numeral(pool.trades24h.sells)}</span>` },
];

export function scanner(host, pools, select, { searchInput, initialSector = '', onSectorChange } = {}) {
  const overview = Boolean(searchInput);
  const exchanges = [...new Set(pools.map((pool) => pool.dexId).filter(Boolean))].sort();
  const sectors = [...new Set(pools.map((pool) => pool.sector).filter(Boolean))].sort();
  const overviewColumns = ['pair', 'sector', 'volume', 'liquidity', 'turnover', 'price', 'change', 'buys'];
  const shown = overview ? overviewColumns.map((id) => columns.find((column) => column.id === id))
    : columns.filter((column) => column.id !== 'turnover');
  host.innerHTML = `<section class="panel"><div class="panel-head">
    <div><h2>${overview ? 'Solana DEX scanner' : 'Pool scanner'}</h2><p>${overview ? 'Compare 24h turnover with reserves and trade counts' : 'Filter and compare pools on Solana'}</p></div>
    <div class="toolbar">
      ${overview ? `<select data-sector-filter aria-label="Filter pool sector"><option value="">All sectors</option>${sectors.map((sector) => `<option value="${safe(sector)}" ${sector === initialSector ? 'selected' : ''}>${safe(sector)}</option>`).join('')}</select>`
        : '<input type="search" id="pool-search" aria-label="Search pools" placeholder="Pair or address">'}
      <select data-exchange-filter aria-label="Filter DEX"><option value="">All DEXs</option>${exchanges.map((dex) => `<option value="${safe(dex)}">${safe(dex)}</option>`).join('')}</select>
      <input class="liquidity-filter" type="number" min="0" placeholder="Min. liquidity" aria-label="Minimum liquidity in USD">
    </div></div><div data-results></div></section>`;
  const search = searchInput ?? host.querySelector('input[type=search]');
  const exchange = host.querySelector('[data-exchange-filter]');
  const sector = host.querySelector('[data-sector-filter]');
  const liquidity = host.querySelector('input[type=number]');
  const results = host.querySelector('[data-results]');
  let current = overview ? { sorting: [{ id: 'volume', desc: true }], globalFilter: search.value,
    pagination: { pageIndex: 0, pageSize: 8 }, rowSelection: {} } : state.mode === 'new'
      ? { ...tableSettings, sorting: [{ id: 'created', desc: true }], pagination: { pageIndex: 0, pageSize: 8 } } : tableSettings;
  search.value = current.globalFilter;
  const instance = createTable({
    data: pools, columns: shown.map((column) => ({ ...column, sortUndefined: 'last',
      accessorFn: (row) => (column.accessorFn ? column.accessorFn(row) : row[column.accessorKey]) ?? undefined })),
    state: current, getRowId: (pool) => pool.address,
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(),
    globalFilterFn: (row, _id, value) => [row.original.name, row.original.address, row.original.mint]
      .some((field) => field?.toLowerCase().includes(value.trim().toLowerCase())),
    getColumnCanGlobalFilter: (column) => column.id === 'pair',
    enableMultiRowSelection: false,
    onStateChange: (updater) => {
      current = typeof updater === 'function' ? updater(current) : updater;
      if (!overview) tableSettings = current;
      draw();
    },
  });
  current = { ...instance.initialState, ...current };
  function draw() {
    const selected = pools.filter((pool) => (!exchange.value || exchange.value === pool.dexId) &&
      (!sector?.value || sector.value === pool.sector) &&
      (!Number(liquidity?.value) || pool.reserveUsd >= Number(liquidity.value)));
    instance.setOptions((old) => ({ ...old, data: selected, state: current }));
    const headers = instance.getFlatHeaders().map(({ column }) => {
      const order = column.getIsSorted();
      const mark = order ? (order === 'desc' ? ' ↓' : ' ↑') : '';
      return `<button data-sort="${column.id}">${column.columnDef.header}${mark}</button>`;
    });
    const rows = instance.getRowModel().rows;
    const pageCount = instance.getPageCount();
    results.innerHTML = (rows.length ? table(headers, rows.map((row) =>
      `<tr data-selected="${row.original.address === state.pool?.address}">${row.getVisibleCells().map((cell) =>
        `<td class="${['pair', 'dex', 'sector', 'created'].includes(cell.column.id) ? '' : 'num'}">${cell.column.columnDef.display(cell.getValue(), row.original, overview)}</td>`).join('')}</tr>`).join('')) : empty('No pools match this view.'))
      + `<div class="table-foot"><span>${instance.getFilteredRowModel().rows.length} pools</span><div class="toolbar">
      <button class="button" data-page="prev" aria-label="Previous page" ${instance.getCanPreviousPage() ? '' : 'disabled'}>‹</button>
      <span class="num">${pageCount ? current.pagination.pageIndex + 1 : 0} / ${pageCount}</span>
      <button class="button" data-page="next" aria-label="Next page" ${instance.getCanNextPage() ? '' : 'disabled'}>›</button></div></div>`;
  }
  host.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.sort) instance.getColumn(button.dataset.sort).toggleSorting();
    if (button.dataset.page === 'prev') instance.previousPage();
    if (button.dataset.page === 'next') instance.nextPage();
    if (button.dataset.pool) {
      const row = instance.getRow(button.dataset.pool);
      select(row.original);
      row.toggleSelected(true);
      if (!button.isConnected) {
        const selected = [...results.querySelectorAll('[data-pool]')].find((entry) => entry.dataset.pool === row.id);
        selected?.focus({ preventScroll: true });
      }
    }
  });
  search.oninput = () => { instance.setPageIndex(0); instance.setGlobalFilter(search.value); };
  exchange.onchange = () => instance.setPageIndex(0);
  if (sector) sector.onchange = () => { instance.setPageIndex(0); onSectorChange?.(sector.value); };
  liquidity?.addEventListener('input', () => instance.setPageIndex(0));
  instance.setOptions((old) => ({ ...old, autoResetPageIndex: false }));
  if (current.pagination.pageIndex * current.pagination.pageSize >= pools.length) {
    current = { ...current, pagination: { ...current.pagination, pageIndex: 0 } };
  }
  draw();
  function setSector(name) {
    if (!sector) return;
    sector.value = name;
    sector.onchange();
  }
  return { setSector, redraw: draw };
}

function liveDetails(pool, response) {
  const { pool: live, reference } = response;
  const { buys, sells } = live.trades24h;
  const buyShare = Number.isFinite(buys) && Number.isFinite(sells) && buys + sells > 0 ? buys / (buys + sells) * 100 : null;
  return metricStrip([
    ['24h volume', usd(live.volumeUsd.h24), '1h ' + usd(live.volumeUsd.h1) + ' · 6h ' + usd(live.volumeUsd.h6)],
    ['Reported reserve', usd(live.reserveUsd), 'Indexed pool reserve'],
  ]) + `<div class="panel-pad">${detail([
    ['Pool price', usd(live.baseTokenPriceUsd, false)], ['CoinGecko reference', usd(reference.price, false)],
    ['Price deviation', `<span class="${Math.abs(reference.deviation) > 2 ? 'warn' : ''}">${signed(reference.deviation)}</span>`],
    ['Reference time', utc(reference.updatedAt ? reference.updatedAt * 1000 : null)],
    ['24h buys / sells', numeral(buys) + ' / ' + numeral(sells)],
    ['Buy share of trade count', percent(buyShare)], ['Created', utc(live.createdAt)],
    ['Reported market cap', usd(live.marketCapUsd)], ['Fully diluted valuation', usd(live.fdvUsd)],
    ['Pool source', source(pool.address)],
  ])}</div><div class="proof">Pool data observed ${utc(live.observedAt)} · CoinGecko Onchain API</div>`;
}

export function poolChart(host, pool, { summary = '', actions = '' } = {}) {
  const buttons = intervals.map((interval) =>
    `<button class="button" data-interval="${interval}" data-active="${interval === state.interval}">${interval}</button>`).join('');
  host.innerHTML = panel(pool ? poolTitle(pool) : 'Pool price & volume',
    `${summary}<div class="chart" data-candles>${chartEmpty(pool ? 'Loading pool candles…' : 'Select a pool to chart its price and volume.')}</div>
    <div class="pool-chart-foot"><div class="proof" data-chart-source>${pool ? source(pool.address) : 'Pool OHLCV · USD'}</div>${actions}</div>`,
    pool ? (pool.dexId ? safe(pool.dexId) + ' · ' : '') + 'Solana · OHLCV and volume' : 'Solana pool analytics',
    pool ? `<div class="tabs">${buttons}</div>` : '');
  if (!pool) return;
  const chart = host.querySelector('[data-candles]');
  const proof = host.querySelector('[data-chart-source]');
  let sequence = 0;
  async function load(interval) {
    const request = ++sequence;
    state.interval = interval;
    chart.dataset.interval = interval;
    unmountChart(chart);
    chart.innerHTML = chartEmpty('Loading pool candles…');
    for (const button of host.querySelectorAll('[data-interval]')) button.dataset.active = button.dataset.interval === interval;
    try {
      const feed = await api('/pool/' + encodeURIComponent(pool.address) + '/candles?interval=' + interval);
      if (!chart.isConnected || request !== sequence) return;
      proof.innerHTML = `Observed ${utc(feed.asOf)} · ${source(pool.address)}`;
      await candleChart(chart, feed, interval);
    } catch (error) {
      if (chart.isConnected && request === sequence) chart.innerHTML = chartEmpty(error.message);
    }
  }
  host.onclick = (event) => {
    const interval = event.target.closest('[data-interval]')?.dataset.interval;
    if (interval && interval !== state.interval) void load(interval);
  };
  void load(state.interval);
}

export function radar(main, poolsFromSnapshot, select, title) {
  main.innerHTML = title('Live DEX Radar', 'Compare turnover, reserves and trades, then follow new pools through D7 and D30.');
  main.insertAdjacentHTML('beforeend', `<div class="module-stack"><div class="toolbar module-tabs">${Object.entries(modes).map(([key, label]) =>
    `<button class="button" data-mode="${key}" data-active="${key === state.mode}">${label}</button>`).join('')}</div>
    <div class="module-stack" id="scan-content"></div><div class="module-grid"><div id="pool-chart"></div><div id="pool-details"></div></div></div>`);
  const content = main.querySelector('#scan-content');
  const chart = main.querySelector('#pool-chart');
  const attributes = main.querySelector('#pool-details');
  function showPool(pool) {
    select(pool);
    const prior = chart.querySelector('[data-candles]');
    if (prior) unmountChart(prior);
    poolChart(chart, pool);
    const status = pool ? 'Loading price and pool activity…' : 'Select a pool to inspect its prices and activity.';
    attributes.innerHTML = panel('Pool analytics', empty(status));
    if (!pool) return;
    const holderLink = pool.mint ? '<a class="button" href="#intelligence">Open X-Ray</a>' : '';
    api('/pool/' + encodeURIComponent(pool.address)).then((response) => {
      if (attributes.isConnected && state.pool?.address === pool.address) {
        attributes.innerHTML = panel('Pool analytics', liveDetails(pool, response),
          'Deviation compares two USD price sources', holderLink);
      }
    }).catch((error) => {
      if (attributes.isConnected && state.pool?.address === pool.address) {
        attributes.innerHTML = panel('Pool analytics', empty(error.message) + `<div class="proof">${source(pool.address)}</div>`, '', holderLink);
      }
    });
  }
  let requestCount = 0;
  async function loadMode(mode) {
    state.mode = mode;
    const request = ++requestCount;
    for (const button of main.querySelectorAll('[data-mode]')) button.dataset.active = button.dataset.mode === mode;
    content.innerHTML = panel('Pool scanner', empty('Loading pools…'));
    try {
      const feed = mode === 'scanner' ? state.market : await api('/scan/' + mode);
      if (!content.isConnected || request !== requestCount) return;
      content.innerHTML = '<div data-scanner></div>';
      let pools = mode === 'scanner' ? poolsFromSnapshot : feed?.pools ?? [];
      const index = new Map(state.market?.pools.map((item) => [item.mint, item.sector]));
      pools = pools.map((pool) => ({ ...pool, sector: pool.sector ?? index.get(pool.mint) }));
      if (!pools.some((pool) => pool.address === state.pool?.address)) showPool(pools[0] ?? null);
      scanner(content.querySelector('[data-scanner]'), pools, showPool);
      if (feed?.asOf) content.insertAdjacentHTML('beforeend', `<div class="proof">Feed observed ${utc(feed.asOf)} · CoinGecko Onchain API</div>`);
      if (mode === 'new') {
        const rows = await api('/survival');
        if (!content.isConnected || request !== requestCount) return;
        content.insertAdjacentHTML('beforeend', panel('Launchpad survival', table(['Window', 'Matured pools', 'Measured', 'Reserve ≥ $10K'], rows.map((row) =>
          `<tr><td>D${row.days}</td><td>${row.eligible}</td><td>${row.observed}</td><td>${row.observed ? row.survived + ' / ' + row.observed
            : row.eligible ? 'No samples at target age' : row.nextTargetAt ? 'First target ' + utc(row.nextTargetAt)
              : 'Waiting for a launch snapshot'}</td></tr>`).join('')), 'Collected Solana launches · up to ±1 hour at target age'));
      }
    } catch (error) {
      if (content.isConnected && request === requestCount) content.innerHTML = panel('Pool scanner', empty(error.message));
    }
  }
  for (const button of main.querySelectorAll('[data-mode]')) button.onclick = () => void loadMode(button.dataset.mode);
  showPool(state.mode === 'scanner'
    ? poolsFromSnapshot.find((pool) => pool.address === state.pool?.address) ?? poolsFromSnapshot[0] ?? null : null);
  void loadMode(state.mode);
}
