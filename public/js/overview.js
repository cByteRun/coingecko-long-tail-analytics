import { api } from './api.js';
import { unmountChart } from './charts.js';
import { poolChart, scanner } from './dex-scanner.js';
import { state, empty, icon, numeral, percent, safe, sign, signed, usd, utc } from './state.js';

const view = { sector: '', mode: null };
const poolVolume = (pool) => pool.volumeUsd.h24;
const byVolume = (a, b) => (poolVolume(b) ?? -1) - (poolVolume(a) ?? -1);

function metric(label, value, note, glyph, tone) {
  return `<div class="desk-metric" data-tone="${tone}">
    <dt>${icon(glyph)} ${label}</dt><dd class="num">${value}</dd><small>${note}</small>
  </div>`;
}

function poolSummary(pool) {
  if (!pool) return '';
  const buys = pool.trades24h?.buys;
  const sells = pool.trades24h?.sells;
  const hasTrades = Number.isFinite(buys) && Number.isFinite(sells) && buys + sells > 0;
  return `<div class="desk-pool-stats">
    <div><small>Snapshot price</small><strong class="num">${usd(pool.baseTokenPriceUsd, false)}</strong>
      <span class="delta ${sign(pool.priceChangePct.h24)}">${signed(pool.priceChangePct.h24)}</span></div>
    <div><small>24h pool volume</small><strong class="num">${usd(poolVolume(pool))}</strong></div>
    <div><small>Reported reserve</small><strong class="num">${usd(pool.reserveUsd)}</strong></div>
    <div class="desk-trade-count"><small>Trade count · 24h</small><strong class="num"><span class="up">${numeral(buys)} buys</span>
      <span class="down">${numeral(sells)} sells</span></strong>
      ${hasTrades ? '<div class="desk-trade-bar" aria-hidden="true"><span style="width:' + (buys / (buys + sells) * 100) + '%"></span></div>' : ''}</div>
  </div>`;
}

function survivalSummary(rows) {
  if (!rows?.length) return empty('Launch history is unavailable.');
  const tracked = rows[0].tracked;
  return `<dl class="desk-survival-results">${rows.map((row) =>
    `<div><dt>D${row.days}</dt><dd class="${row.observed ? 'num' : 'desk-survival-status'}">
      ${row.observed ? percent(row.survived / row.observed * 100) : row.eligible ? 'No samples' : 'Pending'}</dd>
      <dd class="desk-survival-note">${row.observed
        ? row.survived + ' passed · ' + row.observed + ' / ' + row.eligible + ' measured'
        : row.eligible ? '0 / ' + row.eligible + ' matured pools measured'
          : row.nextTargetAt ? 'First target ' + utc(row.nextTargetAt) : 'Waiting for a launch snapshot'}</dd></div>`).join('')}</dl>
    <p class="desk-method">${Number.isFinite(tracked) ? numeral(tracked) + ' launches in saved snapshots · ' : ''}
      Reserve ≥ ${usd(rows[0].threshold)} within ±1h of target age</p>`;
}

export function overview(main, snapshot) {
  const pools = [...(snapshot?.pools ?? [])].sort(byVolume);
  const sectors = snapshot?.sectors ?? [];
  const known = sectors.filter((sector) => sector.name !== 'Unclassified' && sector.volume > 0);
  const comparable = sectors.filter((sector) => Number.isFinite(sector.delta))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const strongest = comparable.find((sector) => sector.name !== 'Unclassified' && sector.delta !== 0);
  const lead = strongest ?? known[0];
  const poolByAddress = new Map(pools.map((pool) => [pool.address, pool]));
  const signalPool = poolByAddress.get(strongest?.drivers[0]?.address) ?? pools.find((pool) => pool.sector === lead?.name);
  const measured = pools.filter((pool) => Number.isFinite(poolVolume(pool)));
  const volume = measured.reduce((total, pool) => total + poolVolume(pool), 0);
  const concentration = volume > 0 ? measured.slice(0, 3).reduce((sum, pool) => sum + poolVolume(pool), 0) / volume * 100 : null;
  const classified = volume > 0 ? known.reduce((sum, sector) => sum + sector.volume, 0) / volume * 100 : null;
  const rotationAvailable = comparable.length > 0;
  let flowMode = rotationAvailable ? view.mode ?? 'rotation' : 'share';
  let focus = sectors.some((sector) => sector.name === view.sector) ? view.sector : '';
  const search = document.querySelector('#market-search');

  main.innerHTML = `<div class="overview">
    <header class="desk-hero">
      <div class="desk-hero-copy">
        <h1>Solana research desk</h1>
        <p>Trace sector flows, check wallet exposure, and build a recap from the same Solana snapshot.</p>
      </div>
      <img class="desk-hero-art" src="/desk-flow.svg" alt="" width="520" height="152">
      <a class="button desk-hero-link" href="#dex" data-open-radar>${icon('radar')} Open DEX Radar ${icon('arrow-up-right')}</a>
    </header>

    <dl class="desk-metrics" aria-label="Sampled market metrics">
      ${metric('Sampled turnover · 24h', usd(measured.length ? volume : null), measured.length + ' / ' + pools.length + ' pools with volume', 'chart-no-axes-column-increasing', 'mint')}
      ${metric('Volume concentration', percent(concentration), 'Share in the top ' + (measured.length ? Math.min(3, measured.length) : 3) + ' pools', 'chart-pie', 'violet')}
      ${metric('Classified volume', percent(classified), 'Share assigned to a known sector', 'layers', 'teal')}
      ${metric(strongest ? 'Largest sector shift' : 'Leading classified sector', safe(lead?.name ?? '—'),
        strongest ? '<strong class="' + sign(strongest.delta) + '">' + signed(strongest.delta, ' pp') + '</strong> · matched pool volume'
          : lead ? percent(lead.share) + ' of sampled turnover' : 'Requires a classified pool', 'activity', 'violet')}
    </dl>

    <div class="desk-workspace">
      <section class="desk-chart-region" aria-label="Selected pool price and volume" id="desk-pool-chart"></section>
      <div class="desk-side">
        <section class="panel desk-flow" aria-labelledby="desk-flow-title">
          <div class="panel-head"><div><h2 id="desk-flow-title">Sector flows</h2><p id="desk-flow-subtitle"></p></div>
            <div class="control-group" role="group" aria-label="Sector flow metric">
              <button class="button button-chip" type="button" data-flow-mode="share">Share</button>
              <button class="button button-chip" type="button" data-flow-mode="rotation" ${rotationAvailable ? '' : 'disabled'}>Rotation</button>
            </div></div>
          <div class="desk-sector-list" id="desk-sectors"></div>
          <div id="desk-flow-evidence" class="desk-flow-evidence"></div>
        </section>
        <section class="panel desk-survival">
          <div class="panel-head"><h2>Launchpad survival</h2>
            <a class="button button-chip" href="#dex" data-open-launches>New launches ${icon('arrow-up-right')}</a></div>
          <div id="desk-launch-results">${empty('Loading launch cohorts…')}</div>
        </section>
      </div>
    </div>

    <div id="desk-scanner"></div>
    <div class="desk-proof"><span>CoinGecko Onchain API · USD</span><span>Pool snapshot · ${utc(snapshot?.asOf)}</span></div>
  </div>`;

  const root = main.firstElementChild;
  const $ = (selector) => root.querySelector(selector);
  const chart = $('#desk-pool-chart');

  function showPool(pool) {
    state.pool = pool;
    const prior = chart.querySelector('[data-candles]');
    if (prior) unmountChart(prior);
    poolChart(chart, pool, {
      summary: poolSummary(pool),
      actions: pool?.mint ? '<a class="button button-chip" href="#intelligence">Risk &amp; holders ' + icon('arrow-up-right') + '</a>' : '',
    });
  }
  showPool(poolByAddress.get(state.pool?.address) ?? signalPool ?? pools[0]);

  const board = scanner($('#desk-scanner'), pools, (pool) => {
    showPool(pool);
    chart.scrollIntoView({ block: 'nearest' });
  }, {
    searchInput: search, initialSector: focus,
    onSectorChange(name) { view.sector = focus = name; renderFlow(); },
  });
  search.onkeydown = (event) => {
    if (event.key === 'Enter') $('#desk-scanner').scrollIntoView({ block: 'start' });
  };

  function renderFlow() {
    const rotation = flowMode === 'rotation';
    const source = rotation ? comparable : sectors.filter((sector) => sector.share > 0);
    const max = rotation ? Math.max(0, ...source.map((sector) => Math.abs(sector.delta))) : 100;
    $('#desk-flow-subtitle').textContent = rotation ? snapshot.comparison.matched + ' matched pools · change in volume share'
      : rotationAvailable ? 'Share of sampled 24h turnover' : '24h volume share · prior observation pending';
    for (const button of root.querySelectorAll('[data-flow-mode]')) button.setAttribute('aria-pressed', button.dataset.flowMode === flowMode);
    $('#desk-sectors').innerHTML = source.length ? source.map((sector) => {
      const value = rotation ? sector.delta : sector.share;
      return `<button type="button" data-desk-sector="${safe(sector.name)}" class="desk-sector" aria-pressed="${focus === sector.name}">
        <span>${safe(sector.name)}</span><strong class="num ${rotation ? sign(value) : ''}">${rotation ? signed(value, ' pp') : percent(value)}</strong>
        <span class="desk-sector-track" data-view="${flowMode}" aria-hidden="true">
          <span class="${rotation ? sign(value) : sector.name === 'Unclassified' ? 'unclassified' : ''}" style="width:${max ? Math.abs(value) / max * (rotation ? 50 : 100) : 0}%"></span>
        </span>
      </button>`;
    }).join('') : empty('Sector volume appears when a pool snapshot is available.');

    const selected = sectors.find((sector) => sector.name === focus) ?? lead ?? sectors[0];
    if (!selected) { $('#desk-flow-evidence').replaceChildren(); return; }
    const drivers = rotation && selected.drivers.length ? selected.drivers : [];
    const rows = (drivers.length ? drivers : pools.filter((pool) => pool.sector === selected.name)).slice(0, 2);
    $('#desk-flow-evidence').innerHTML = `<div class="desk-evidence-head"><h3>${safe(selected.name)} · ${drivers.length ? 'rotation drivers' : 'top pools'}</h3>
      <button type="button" class="desk-text-action" data-open-pulse="${safe(selected.name)}">Narrative Pulse ${icon('arrow-up-right')}</button></div>
      ${rows.map((row) => `<button type="button" class="desk-evidence-row" data-evidence-pool="${safe(row.address)}">
        <span>${safe(row.name)} <small>${safe(row.dexId)}</small></span><b class="num ${sign(row.delta)}">${drivers.length ? signed(row.delta, ' pp') : usd(poolVolume(row))}</b>
      </button>`).join('')}`;
  }
  renderFlow();

  root.addEventListener('click', (event) => {
    const control = event.target.closest('button, a');
    if (!control) return;
    const data = control.dataset;
    if (data.flowMode) { view.mode = flowMode = data.flowMode; renderFlow(); }
    if (data.deskSector) {
      const name = data.deskSector;
      board.setSector(focus === name ? '' : name);
      [...root.querySelectorAll('[data-desk-sector]')].find((entry) => entry.dataset.deskSector === name)?.focus({ preventScroll: true });
    }
    if (data.openPulse) { state.sector = data.openPulse; location.hash = 'narratives'; }
    if (data.evidencePool) {
      const pool = poolByAddress.get(data.evidencePool);
      if (pool) { showPool(pool); board.redraw(); chart.scrollIntoView({ block: 'nearest' }); }
    }
    if ('openRadar' in data) { state.sector = focus; state.mode = 'scanner'; }
    if ('openLaunches' in data) { state.sector = ''; state.mode = 'new'; }
  });
  document.querySelector('#top-recap').onclick = () => { state.sector = focus || lead?.name || ''; };

  api('/survival').then((rows) => {
    if (root.isConnected) $('#desk-launch-results').innerHTML = survivalSummary(rows);
  }).catch(() => {
    if (root.isConnected) $('#desk-launch-results').innerHTML = empty('Launch history is unavailable.');
  });
}
