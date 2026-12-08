import { api } from './api.js';
import { state, empty, panel, safe, utc, usd, percent, signed, poolUrl, source, numeral } from './state.js';

function reportLines(report) {
  const rotation = report.sector?.delta;
  return [
    'Observed 24h DEX volume: ' + usd(report.summary.volume),
    'Sample: ' + numeral(report.summary.count) + ' of ' + numeral(report.coverage.count) + ' Solana pools',
    ...(report.sector ? ['Sample volume share: ' + percent(report.sector.share)] : []),
    ...(Number.isFinite(rotation) ? ['Change on matched pools: ' + signed(rotation, ' pp'),
      'Matched pools: ' + report.snapshot.comparison.matched + ' · previous ' + utc(report.snapshot.comparison.previousAsOf)] : []),
  ];
}

function recap(report) {
  return `<article class="recap"><small class="num">SOLANA ALPHA DESK · ${utc(report.snapshot.asOf)}</small>
    <h2>${safe(report.title)}</h2>${reportLines(report).map((line) => `<p>${safe(line)}</p>`).join('')}
    ${report.leaders.map((pool) => `<p>${safe(pool.name)} · ${usd(pool.volume)} · ${source(pool.address)}</p>`).join('')}
    <p class="muted">Powered by CoinGecko API</p></article>`;
}

function downloadReport(report) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 660;
  const context = canvas.getContext('2d');
  context.fillStyle = '#11141c';
  context.fillRect(0, 0, 1200, 660);
  context.fillStyle = '#b5a4ff';
  context.fillRect(0, 0, 1200, 9);
  context.font = '600 21px monospace';
  context.fillText('SOLANA ALPHA DESK  /  ' + utc(report.snapshot.asOf), 55, 72);
  context.fillStyle = '#f3f1fb';
  context.font = '600 55px system-ui';
  context.fillText(report.title, 55, 151, 1090);
  context.font = '27px system-ui';
  reportLines(report).forEach((line, i) => context.fillText(line, 55, 226 + i * 42, 1090));
  context.fillStyle = '#aab3c6';
  context.font = '22px monospace';
  report.leaders.forEach((pool, i) => context.fillText(pool.name + '  ·  ' + usd(pool.volume), 55, 462 + i * 39, 1090));
  context.fillStyle = '#b5a4ff';
  context.fillText('Powered by CoinGecko API', 55, 618);
  const link = Object.assign(document.createElement('a'), { download: 'solana-dex-recap.png', href: canvas.toDataURL('image/png') });
  link.click();
}

function reportControls(host, report, published = false) {
  const url = location.origin + '/report/' + encodeURIComponent(report.id);
  const short = [report.title, reportLines(report)[0], utc(report.snapshot.asOf), url, 'Data: CoinGecko API'].join('\n');
  const long = [report.title, ...reportLines(report), 'Observed ' + utc(report.snapshot.asOf),
    ...report.leaders.map((pool) => pool.name + ' · ' + usd(pool.volume) + ' · ' + poolUrl(pool.address)),
    'Powered by CoinGecko API', url].join('\n');
  host.innerHTML = recap(report) + `<div class="toolbar"><button class="button button-primary" data-export>Download PNG</button>
    ${published ? '' : `<a class="button" href="${url}">Open saved recap ↗</a>`}
    <a class="button" download="snapshot.json" href="/api/reports/${safe(report.id)}">Download evidence JSON</a></div>
    <label for="copy-text">Post text</label><textarea readonly class="copy-field" id="copy-text"></textarea>
    <div class="toolbar"><button class="button" data-copy="x">Copy for X</button><button class="button" data-copy="telegram">Copy for Telegram</button><span role="status" data-copy-status></span></div>`;
  const field = host.querySelector('textarea');
  field.value = short;
  host.querySelector('[data-export]').onclick = () => downloadReport(report);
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
  main.innerHTML = title('1-Click Media Studio', 'Turn the saved Solana snapshot into a sourced market recap.') +
    panel('Create a recap', `<div class="panel-pad"><form><label>Market scope<select name="sector"><option value="">All sampled pools</option>
    ${(state.market?.sectors ?? []).map((sector) => `<option ${sector.name === state.sector ? 'selected' : ''} value="${safe(sector.name)}">${safe(sector.name)}</option>`).join('')}</select></label>
    <button class="button button-primary" ${state.market?.pools.length ? '' : 'disabled'}>Generate recap</button></form>
    <p class="muted">Snapshot ${utc(state.market?.asOf)} · Only market data is included.</p></div>`) +
    '<div id="report-result" class="stack" style="margin-top:14px"></div>';
  const form = main.querySelector('form');
  const host = main.querySelector('#report-result');
  if (state.report) reportControls(host, state.report);
  form.onsubmit = async (event) => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      state.report = await api('/reports', { method: 'POST', body: { sector: form.elements.sector.value } });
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
