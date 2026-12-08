import { api } from './api.js';
import { state, cssToken, empty, panel, safe, utc, usd, percent, signed, sign, poolUrl, source, numeral, table, poolIdentity } from './state.js';

function reportLines(report) {
  const rotation = report.sector?.delta;
  return [
    'Observed 24h DEX volume: ' + usd(report.summary.volume),
    'Sample: ' + numeral(report.summary.count) + ' of ' + numeral(report.coverage.count) + ' Solana pools',
    ...(report.sector ? ['Sample volume share: ' + percent(report.sector.share)] : []),
    ...(Number.isFinite(rotation) ? ['Change on matched pools: ' + signed(rotation, ' pp') +
      (Number.isFinite(report.sector?.previousShare) ? ' (' + percent(report.sector.previousShare) + ' → ' + percent(report.sector.currentShare) + ')' : ''),
      'Matched pools: ' + report.snapshot.comparison.matched + ' · previous ' + utc(report.snapshot.comparison.previousAsOf)] : []),
  ];
}

function leadLine(pool) {
  return pool.name + (pool.dexId ? ' (' + pool.dexId + ')' : '') + ' · ' + usd(pool.volume) +
    (Number.isFinite(pool.delta) ? ' · ' + signed(pool.delta, ' pp') : '');
}

function recap(report) {
  return `<article class="recap"><header class="recap-brand"><img src="/alpha-desk.svg" alt=""><strong>Alpha Desk</strong>
    <time class="num" datetime="${safe(report.snapshot.asOf)}">${utc(report.snapshot.asOf)}</time></header>
    <h2>${safe(report.title)}</h2>${reportLines(report).map((line) => `<p>${safe(line)}</p>`).join('')}
    ${report.leaders.map((pool) => `<p>${safe(leadLine(pool))} · ${source(pool.address)}</p>`).join('')}
    <p class="muted"><a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">Powered by CoinGecko API</a></p></article>`;
}

function evidence(report) {
  const comparison = report.snapshot.comparison;
  const matched = Number.isFinite(report.sector?.delta);
  const rows = report.leaders.map((pool) => `<tr><td>${poolIdentity(pool)}</td>
    <td class="num">${usd(pool.volume)}</td>${matched ? `<td class="num">${usd(pool.previousVolume)}</td>
    <td class="num ${sign(pool.delta)}">${signed(pool.delta, ' pp')}</td>` : ''}
    <td>${source(pool.address)}</td></tr>`).join('');
  return panel('Proof of data',
    (rows ? table(['Pool', '24h volume', ...(matched ? ['Prior volume', 'Contribution'] : []), 'Source'], rows)
      : empty('No pool volume is available in this report.')) +
    `<div class="proof">Snapshot ${utc(report.snapshot.asOf)} · ${safe(report.snapshot.source?.provider ?? 'CoinGecko API')}
      ${matched ? ' · matched denominator ' + usd(comparison?.priorTotal) + ' → ' + usd(comparison?.currentTotal)
        : ' · sample turnover ' + usd(report.coverage.volume)}</div>`,
    matched ? 'Pools ranked by absolute contribution to sector change' : 'Pools ranked by observed 24h volume');
}

async function reportPng(report) {
  const display = cssToken('font-display'), sans = cssToken('font-sans'), mono = cssToken('font-mono');
  const mark = new Image();
  mark.src = '/alpha-desk.png';
  await Promise.allSettled([
    mark.decode(),
    document.fonts.load('700 54px ' + display),
    document.fonts.load('400 27px ' + sans),
    document.fonts.load('400 22px ' + mono),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 660;
  const context = canvas.getContext('2d');
  context.fillStyle = cssToken('bg-surface');
  context.fillRect(0, 0, 1200, 660);
  context.fillStyle = cssToken('accent-primary');
  context.fillRect(0, 0, 1200, 5);
  if (mark.naturalWidth) context.drawImage(mark, 55, 40, 42, 42);
  context.fillStyle = cssToken('text-primary');
  context.font = '700 34px ' + display;
  context.fillText('Alpha Desk', mark.naturalWidth ? 111 : 55, 73);
  context.fillStyle = cssToken('text-secondary');
  context.font = '400 22px ' + mono;
  context.textAlign = 'right';
  context.fillText(utc(report.snapshot.asOf), 1145, 70);
  context.textAlign = 'left';
  context.fillStyle = cssToken('text-primary');
  context.font = '700 54px ' + display;
  context.fillText(report.title, 55, 151, 1090);
  context.font = '400 27px ' + sans;
  reportLines(report).forEach((line, i) => context.fillText(line, 55, 226 + i * 42, 1090));
  context.fillStyle = cssToken('text-secondary');
  context.font = '400 22px ' + mono;
  report.leaders.forEach((pool, i) => context.fillText(leadLine(pool), 55, 462 + i * 39, 1090));
  context.fillStyle = cssToken('accent-primary');
  context.fillText('Powered by CoinGecko API', 55, 618);
  return canvas.toDataURL('image/png');
}

function reportControls(host, report, published = false) {
  const url = location.origin + '/report/' + encodeURIComponent(report.id);
  const finding = Number.isFinite(report.sector?.delta) ? 'Matched volume share ' + signed(report.sector.delta, ' pp')
    : report.sector && Number.isFinite(report.sector.share) ? percent(report.sector.share) + ' of sampled Solana DEX volume'
      : reportLines(report)[0];
  const short = [report.title, finding, utc(report.snapshot.asOf), url, 'Data: CoinGecko API'].join('\n');
  const long = [report.title, ...reportLines(report), 'Observed ' + utc(report.snapshot.asOf),
    ...report.leaders.map((pool) => leadLine(pool) + ' · ' + poolUrl(pool.address)),
    'Powered by CoinGecko API', url].join('\n');
  host.innerHTML = `<div class="module-grid recap-workbench">${recap(report)}
    ${panel('Post draft', `<div class="panel-pad"><label for="copy-text">Text for X / Telegram</label><textarea readonly class="copy-field" id="copy-text"></textarea>
    <div class="toolbar"><button class="button" data-copy="x">Copy for X</button><button class="button" data-copy="telegram">Copy for Telegram</button><span role="status" data-copy-status></span></div></div>`,
      'Uses the same evidence as the exported card')}</div>
    <div class="toolbar recap-open-actions"><a class="button button-primary" aria-disabled="true" download="solana-dex-recap.png" data-export>Download PNG</a>
    ${published ? '' : `<a class="button" href="${url}">Open saved recap ↗</a>`}
    <a class="button" download="snapshot.json" href="/api/reports/${safe(report.id)}">Download evidence JSON</a></div>
    ${evidence(report)}`;
  const field = host.querySelector('textarea');
  field.value = short;
  const png = host.querySelector('[data-export]');
  void reportPng(report).then((url) => {
    if (!png.isConnected) return;
    png.href = url;
    png.removeAttribute('aria-disabled');
  }).catch(() => { if (png.isConnected) png.textContent = 'PNG unavailable'; });
  for (const button of host.querySelectorAll('[data-copy]')) {
    button.onclick = async () => {
      field.value = button.dataset.copy === 'x' ? short : long;
      const status = host.querySelector('[data-copy-status]');
      try { await navigator.clipboard.writeText(field.value); status.textContent = 'Copied.'; }
      catch { field.select(); status.textContent = 'Select and copy the text above.'; }
    };
  }
}

export function media(main, title) {
  main.innerHTML = title('Media Studio', 'Turn a Solana market finding into a sourced card and draft for X or Telegram.') +
    panel('Create a recap', `<div class="panel-pad"><form><label>Market scope<select name="sector"><option value="">All sampled pools</option>
    ${(state.market?.sectors ?? []).map((sector) => `<option ${sector.name === state.sector ? 'selected' : ''} value="${safe(sector.name)}">${safe(sector.name)}</option>`).join('')}</select></label>
    <button class="button button-primary" ${state.market?.pools.length ? '' : 'disabled'}>Generate recap</button></form>
    <p class="muted">Snapshot ${utc(state.market?.asOf)} · Only market data is included.</p></div>`) +
    '<div id="report-result" class="module-stack module-result"></div>';
  const form = main.querySelector('form');
  const host = main.querySelector('#report-result');
  if (state.report) reportControls(host, state.report);
  form.onsubmit = async (event) => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      state.report = await api('/reports', { method: 'POST', body: { sector: form.elements.sector.value, asOf: state.market?.asOf } });
      if (host.isConnected) reportControls(host, state.report);
    } catch (error) { if (host.isConnected) host.innerHTML = empty(error.message); }
    finally { button.disabled = false; }
  };
}

export async function published(main, title) {
  main.innerHTML = title('Published recap', 'Saved market data and sources for this Solana report.') + '<div class="stack" id="report-result"></div>';
  const host = main.querySelector('#report-result');
  host.innerHTML = empty('Loading report…');
  const id = location.pathname.split('/').at(-1);
  try { reportControls(host, await api('/reports/' + encodeURIComponent(id)), true); }
  catch (error) { host.innerHTML = empty(error.message); }
}
