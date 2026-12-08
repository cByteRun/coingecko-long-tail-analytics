import { scanner, poolChart } from './dex-scanner.js';
import { unmountChart } from './charts.js';
import { sectorMap } from './heatmap.js';
import { state, usd, numeral, percent, signed, sign, utc, safe, icon, source, empty, panel } from './state.js';

function total(values) {
  const available = values.filter(Number.isFinite);
  return available.length ? available.reduce((sum, value) => sum + value, 0) : null;
}

function insight(pools, sectors, volume, comparison) {
  const known = sectors.filter((sector) => sector.name !== 'Unclassified' && sector.volume > 0);
  const mover = [...known].filter((sector) => Number.isFinite(sector.delta) && sector.delta !== 0)
    .sort((left, right) => Math.abs(right.delta) - Math.abs(left.delta))[0];
  if (mover) {
    return {
      label: 'Biggest sector move', headline: mover.name + ' ' + signed(mover.delta, ' pp'), tone: sign(mover.delta),
      detail: 'Change in 24h volume share across ' + numeral(comparison.matched) + ' matched pools.',
      sector: mover.name,
    };
  }

  const leader = known[0];
  if (leader) {
    return {
      label: 'Leading classified sector', headline: leader.name + ' · ' + percent(leader.share),
      detail: 'Share of sampled 24h volume. ' + (comparison?.priorTotal > 0 && comparison?.currentTotal > 0
        ? 'No classified sector shift is available.' : 'Sector rotation needs a comparable prior snapshot.'),
      sector: leader.name,
    };
  }

  const top = pools.filter((pool) => pool.volumeUsd.h24 > 0)
    .sort((left, right) => right.volumeUsd.h24 - left.volumeUsd.h24).slice(0, 3);
  if (volume > 0 && top.length) {
    const share = total(top.map((pool) => pool.volumeUsd.h24)) / volume * 100;
    return {
      label: 'Volume concentration', headline: percent(share) + ' in ' + top.length + (top.length === 1 ? ' pool' : ' pools'),
      detail: 'Share of sampled 24h volume in the largest pools. Sector coverage is limited.',
      pool: top[0],
    };
  }

  return {
    label: 'Solana market snapshot', headline: state.loading ? 'Loading market data…' : pools.length ? 'Volume data unavailable' : 'No saved snapshot yet',
    detail: state.loading ? 'Reading the local CoinGecko snapshot.' : pools.length ? 'Pool details remain available below.'
      : 'Use Refresh data to load a pool sample from CoinGecko.',
  };
}

function stat(glyph, name, value, note) {
  return `<div class="overview-stat">${icon(glyph)}<div><dt>${name}</dt><dd class="num">${value}</dd><small>${note}</small></div></div>`;
}

function sectorsList(sectors) {
  const valid = sectors.filter((sector) => Number.isFinite(sector.share)).slice(0, 4);
  if (!valid.length) return empty('Sector shares appear when pool volume is available.');
  return `<ul class="overview-sector-list" aria-label="Sampled sector shares">${valid.map((sector) =>
    `<li><button type="button" data-overview-sector="${safe(sector.name)}">
      <span>${safe(sector.name)}</span><span class="num">${percent(sector.share)}</span>
      ${Number.isFinite(sector.delta) ? `<span class="num ${sign(sector.delta)}">${signed(sector.delta, ' pp')}</span>` : ''}
    </button></li>`).join('')}</ul>`;
}

export function overview(main, snapshot) {
  const pools = snapshot?.pools ?? [];
  const sectors = snapshot?.sectors ?? [];
  const volume = total(pools.map((pool) => pool.volumeUsd.h24));
  const reserves = total(pools.map((pool) => pool.reserveUsd));
  const volumeCount = pools.filter((pool) => Number.isFinite(pool.volumeUsd.h24)).length;
  const reserveCount = pools.filter((pool) => Number.isFinite(pool.reserveUsd)).length;
  const finding = insight(pools, sectors, volume, snapshot?.comparison);
  const coverage = snapshot?.legacy ? 'Saved new-pool sample' : 'Megafilter sample';
  const action = finding.sector
    ? `<button type="button" class="overview-inline-link" data-overview-sector="${safe(finding.sector)}">Inspect sector ${icon('arrow-right')}</button>`
    : finding.pool ? `<button type="button" class="overview-inline-link" id="inspect-leader">Inspect leading pool ${icon('arrow-right')}</button>` : '';

  main.innerHTML = `<div class="overview">
    <header class="overview-heading">
      <div><h1>Market overview</h1><p>Solana DEX liquidity, sector rotation and pool activity.</p>
        <p class="overview-mobile-snapshot">${snapshot ? 'Snapshot · ' + utc(snapshot.asOf) : 'CoinGecko · Solana'}</p></div>
      <a class="button button-primary overview-recap" href="#media" ${snapshot?.pools.length ? '' : 'hidden'}>${icon('image')} Create recap</a>
    </header>

    <section class="overview-hero" aria-labelledby="overview-insight">
      <div class="overview-insight">
        <div class="overview-kicker">${icon('activity')} ${finding.label}</div>
        <h2 id="overview-insight" class="${finding.tone ?? ''}">${safe(finding.headline)}</h2>
        <p>${safe(finding.detail)}</p>
        ${action}
      </div>
      <dl class="overview-stats" aria-label="Snapshot totals">
        ${stat('chart-no-axes-column', '24h turnover', usd(volume), snapshot ? numeral(volumeCount) + ' pools with volume' : 'USD')}
        ${stat('droplets', 'Reported reserves', usd(reserves), snapshot ? numeral(reserveCount) + ' pools with reserves' : 'USD')}
        ${stat('layers', 'Pools sampled', snapshot ? numeral(pools.length) : '—', snapshot ? coverage : 'Solana DEXs')}
      </dl>
    </section>

    <div class="overview-market-grid">
      <div id="overview-scanner"></div>
      ${panel('Sector share', `<div class="overview-heatmap" id="overview-heatmap"></div>${sectorsList(sectors)}
        <div class="proof">Share of sampled 24h volume</div>`,
        'Narrative Pulse', '<a class="overview-inline-link" href="#narratives">Explore ↗</a>')}
    </div>

    <section id="overview-detail" aria-label="Selected pool">
      <div class="overview-detail-meta" id="overview-pool-meta"></div>
      <div id="overview-chart"></div>
    </section>
    <div class="overview-proof">${icon('database')} <span>${snapshot ? 'Snapshot ' + utc(snapshot.asOf) + ' · ' + coverage : 'CoinGecko market snapshot'} · USD</span>
      <a href="https://www.geckoterminal.com/solana" target="_blank" rel="noopener noreferrer">GeckoTerminal ↗</a>
    </div>
  </div>`;

  const host = main.querySelector('#overview-chart');
  const poolMeta = main.querySelector('#overview-pool-meta');
  const openSector = (sector) => { state.sector = sector; location.hash = 'narratives'; };
  function show(pool) {
    const prior = host.querySelector('[data-candles]');
    if (prior) unmountChart(prior);
    state.pool = pool;
    poolMeta.innerHTML = pool ? `<div><h2>Selected pool</h2>
      <p>${safe(pool.dexId ?? 'Solana DEX')} · ${usd(pool.reserveUsd)} reserve · ${usd(pool.volumeUsd.h24)} in 24h volume</p></div>
      <div class="toolbar">${pool.mint ? '<a class="button" href="#intelligence">Risk &amp; holders</a>' : ''}
      <a class="button" data-open-radar href="#dex">Open in radar</a>${source(pool.address)}</div>` : '<h2>Pool chart</h2>';
    poolMeta.querySelector('[data-open-radar]')?.addEventListener('click', () => { state.mode = 'scanner'; state.sector = ''; });
    poolChart(host, pool);
  }

  const selectedPool = pools.find((pool) => pool.address === state.pool?.address) ?? finding.pool ?? pools[0] ?? null;
  show(selectedPool);
  sectorMap(main.querySelector('#overview-heatmap'), sectors, openSector);
  scanner(main.querySelector('#overview-scanner'), pools, show, true);

  for (const button of main.querySelectorAll('[data-overview-sector]')) {
    button.onclick = () => openSector(button.dataset.overviewSector);
  }
  main.querySelector('.overview-recap').onclick = () => { state.sector = finding.sector ?? ''; };
  main.querySelector('#inspect-leader')?.addEventListener('click', () => {
    scannerSelect(finding.pool);
    const heading = poolMeta.querySelector('h2');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    main.querySelector('#overview-detail').scrollIntoView({ block: 'start' });
  });

  function scannerSelect(pool) {
    const rowButton = [...main.querySelectorAll('#overview-scanner [data-pool]')]
      .find((button) => button.dataset.pool === pool.address);
    if (rowButton) rowButton.click();
    else show(pool);
  }
}
