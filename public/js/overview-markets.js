import { color, empty, icon, safe, sign, signed, usd } from './state.js';

const columns = [
  ['symbol', 'Market'], ['name', 'Asset'], ['group', 'Group'], ['price', 'Price'],
  ['low', '24h low'], ['high', '24h high'], ['change', '24h change'],
  ['trend', '24h trend'], ['volume', '24h volume'], ['cap', 'Market cap'],
];
const favoritesKey = 'solana-alpha-desk:favorite-markets';
function savedFavorites() {
  try { return new Set(JSON.parse(localStorage.getItem(favoritesKey)) ?? []); }
  catch { return new Set(); }
}
const favorites = savedFavorites();

function sparkline(canvas, prices, positive) {
  const points = prices.slice(-24);
  const finite = points.filter((v) => v > 0);
  if (finite.length < 2) { canvas.replaceWith('—'); return; }
  const low = Math.min(...finite), range = Math.max(...finite) - low;
  const ctx = canvas.getContext('2d');
  ctx.strokeStyle = color(positive ? 'positive' : 'negative');
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  let continuous = false;
  points.forEach((value, i) => {
    if (!(value > 0)) { continuous = false; return; }
    const x = 2 + i * (canvas.width - 4) / (points.length - 1);
    const y = range ? 4 + (1 - (value - low) / range) * (canvas.height - 8) : canvas.height / 2;
    if (continuous) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    continuous = true;
  });
  ctx.stroke();
}

export function tokenTable(host, tokens, options, search) {
  const query = search.toLowerCase().trim();
  const visible = tokens.filter((token) =>
    (!options.favorites || favorites.has(token.id)) && (!options.group || options.group === token.group) &&
    (!options.direction || (options.direction === 'up' ? token.change > 0 : token.change < 0)) &&
    [token.symbol, token.name, token.group].some((value) => value.toLowerCase().includes(query)));
  const { key, desc } = options.sort;
  visible.sort((a, b) => {
    if (a[key] == null) return b[key] == null ? 0 : 1;
    if (b[key] == null) return -1;
    const order = typeof a[key] === 'string' ? a[key].localeCompare(b[key]) : a[key] - b[key];
    return desc ? -order : order;
  });
  const headers = columns.map(([id, title]) => id === 'trend' ? '<th>' + title + '</th>'
    : '<th aria-sort="' + (id === key ? desc ? 'descending' : 'ascending' : 'none') + '"><button data-order="' + id + '">' +
      title + (id === key ? (desc ? ' ↓' : ' ↑') : '') + '</button></th>').join('');
  const rows = visible.map((t) => {
    const logo = '<img class="token-logo" alt="" src="/tokens/' + encodeURIComponent(t.id) + '.png">';
    const favored = favorites.has(t.id);
    return '<tr><td><div class="market-pair"><button class="favorite" data-fav="' + safe(t.id) +
      '" aria-label="Favorite ' + safe(t.symbol) + '" aria-pressed="' + favored + '">' + icon('star') +
      '</button>' + logo + '<a href="https://www.coingecko.com/en/coins/' + encodeURIComponent(t.id) +
      '" target="_blank" rel="noopener noreferrer"><strong>' + safe(t.symbol) + '</strong><small> / USD</small></a></div></td>' +
      '<td>' + safe(t.name) + '</td><td><button class="group-filter" data-group="' + safe(t.group) + '">' + safe(t.group) + '</button></td>' +
      [t.price, t.low, t.high].map((value) => '<td>' + usd(value, false) + '</td>').join('') +
      '<td><span class="delta ' + sign(t.change) + '">' + signed(t.change) + '</span></td><td><canvas width="188" height="40" role="img" aria-label="' +
      safe(t.symbol) + ' · last 24 hourly prices"></canvas></td><td>' + usd(t.volume) + '</td><td>' + usd(t.cap) + '</td></tr>';
  });
  host.innerHTML = rows.length ? '<div class="table-scroll"><table class="table quotes-table"><thead><tr>' + headers +
    '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>' : empty(tokens.length ? 'No tokens match these filters.' : 'Refresh data to load token markets.');
  host.querySelectorAll('canvas').forEach((canvas, i) => sparkline(canvas, visible[i].prices, visible[i].change >= 0));
}

export function toggleFavorite(id) {
  if (favorites.has(id)) favorites.delete(id); else favorites.add(id);
  try { localStorage.setItem(favoritesKey, JSON.stringify([...favorites])); } catch { /* Session-only storage. */ }
}
