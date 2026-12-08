export const state = {
  market: null, pool: null, sector: '', mode: 'scanner', interval: '1h', wallet: '',
  loading: true, report: null,
};
export const usd = (value, compact = true) => Number.isFinite(value)
  ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: compact ? 'compact' : 'standard',
    maximumSignificantDigits: compact ? 4 : 7 }).format(value)
  : '—';
export const numeral = (value) => Number.isFinite(value) ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(value) : '—';
export const percent = (value, suffix = '%') => Number.isFinite(value) ? value.toFixed(2) + suffix : '—';
export const signed = (value, suffix = '%') => Number.isFinite(value) ? (value > 0 ? '+' : '') + percent(value, suffix) : '—';
export const sign = (value) => value > 0 ? 'up' : value < 0 ? 'down' : '';
export const cssToken = (token) => getComputedStyle(document.documentElement).getPropertyValue('--' + token).trim();
export const utc = (date) => date && Number.isFinite(new Date(date).getTime())
  ? new Date(date).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : '—';
export const safe = (value) => String(value ?? '').replace(/[&<>"']/g,
  (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const icon = (name) => `<img alt="" src="/icons/${name}.svg">`;
export const poolUrl = (address) => 'https://www.geckoterminal.com/solana/pools/' + encodeURIComponent(address);
export const scanLink = (section, address) => 'https://solscan.io/' + section + '/' + encodeURIComponent(address);
export const short = (address) => address ? address.slice(0, 5) + '…' + address.slice(-4) : '—';
export const source = (address) => `<a href="${poolUrl(address)}" target="_blank" rel="noopener noreferrer">GeckoTerminal ↗</a>`;
export const poolIdentity = (pool) =>
  `<div class="pool-identity">${safe(pool.name)}<small class="muted num">${pool.dexId ? safe(pool.dexId) + ' · ' : ''}${safe(short(pool.address))}</small></div>`;
export const empty = (message) => `<div class="empty">${safe(message)}</div>`;
export const chartEmpty = (message) => `<div class="chart-empty">${icon('chart-no-axes-combined')}<p>${safe(message)}</p></div>`;
export const table = (headers, rows) => `<div class="table-scroll"><table class="table"><thead><tr>${headers.map((label) => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
export const detail = (data) => `<dl class="detail">${data.map(([name, value]) => `<dt>${name}</dt><dd class="num">${value}</dd>`).join('')}</dl>`;
export const panel = (title, body, subtitle = '', action = '') =>
  `<section class="panel"><div class="panel-head"><div><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div>${action}</div>${body}</section>`;
export const metricStrip = (metrics) => `<dl class="module-stat-grid">${metrics.map(([label, value, note, tone = '']) =>
  `<div class="module-stat"><dt>${label}</dt><dd class="${tone}">${value}</dd><small>${note}</small></div>`).join('')}</dl>`;
