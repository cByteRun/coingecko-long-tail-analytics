import { api } from './api.js';
import { ring, holderHistory } from './heatmap.js';
import { unmountChart } from './charts.js';
import { state, detail, empty, panel, percent, safe, scanLink, short, numeral, usd, utc, table, source, metricStrip } from './state.js';

const addressLink = (address, type = 'account') => address
  ? `<a href="${scanLink(type, address)}" target="_blank" rel="noopener noreferrer">${safe(short(address))} ↗</a>` : '—';
const flag = (value) => value === null ? 'Unavailable' : typeof value === 'boolean' ? (value ? 'Present' : 'Absent') : safe(value);

function activityTable(rows) {
  if (!rows?.length) return empty(rows ? 'No recent trades returned.' : 'Recent trade data unavailable.');
  return table(['Time', 'Side', 'Value', 'Transaction', 'Pool'], rows.map((row) =>
    `<tr><td class="num">${utc(row.time)}</td><td><span class="audit-tag ${row.side === 'buy' ? 'up' : row.side === 'sell' ? 'down' : ''}">${safe(row.side ?? '—')}</span></td>
    <td class="num">${usd(row.value)}</td><td>${addressLink(row.hash, 'tx')}</td><td>${row.pool ? source(row.pool) : '—'}</td></tr>`).join(''));
}

export function intelligence(main, title) {
  main.innerHTML = title('Risk & Holders X-Ray', 'Check token authorities, holder concentration and the transactions behind the activity.') +
    panel('Inspect a mint', `<div class="panel-pad"><form><label>Solana token mint<input name="mint" required value="${safe(state.pool?.mint)}" placeholder="Paste a token mint"></label><button class="button button-primary">Inspect token</button></form></div>`) +
    '<div id="xray-results" class="module-stack module-result"></div>';
  const host = main.querySelector('#xray-results');
  let sequence = 0;
  async function load(mint) {
    const request = ++sequence;
    host.querySelectorAll('.chart').forEach((node) => unmountChart(node));
    host.innerHTML = panel('Token analysis', empty('Loading holders, metadata and activity…'));
    try {
      const data = await api('/token/' + encodeURIComponent(mint));
      if (!host.isConnected || request !== sequence) return;
      const holders = data.holders ?? [];
      const distribution = holders.filter((row) => row.share > 0).map((row) => ({ name: short(row.address), value: row.share }));
      if (distribution.length && data.concentration < 100) distribution.push({ name: 'Other supply', value: 100 - data.concentration });
      const samePool = state.pool?.mint === mint ? state.pool : null;
      const created = Date.parse(samePool?.createdAt);
      const age = Number.isFinite(created) ? Math.max(0, (Date.now() - created) / 86400000) : null;
      const recentBuys = data.trades?.filter((row) => row.side === 'buy').length;
      const recentSells = data.trades?.filter((row) => row.side === 'sell').length;
      host.innerHTML = metricStrip([
        ['Tracked holder share', percent(data.concentration), data.coverage + ' addresses with values · of total supply'],
        ['Indexed DEX reserves', usd(data.reserve), 'Across the token’s indexed pools'],
        ['Recent buys / sells', numeral(recentBuys) + ' / ' + numeral(recentSells),
          data.trades ? data.trades.length + ' returned token trades' : 'Recent trades unavailable'],
      ]) + `<div class="module-grid module-grid-balanced"><div class="module-stack">
      ${panel(safe(data.name ?? 'Token indicators'), `<div class="panel-pad">${detail([
        ['Mint', addressLink(mint, 'token')], ['Token price', usd(data.price, false)],
        ['Mint authority', `<span class="audit-tag">${flag(data.mintAuthority)}</span>`],
        ['Freeze authority', `<span class="audit-tag">${flag(data.freezeAuthority)}</span>`],
        ['Sampled pool age', Number.isFinite(age) ? age.toFixed(1) + ' days' : '—'],
        ['Pool buys / sells · 24h', samePool ? numeral(samePool.trades24h.buys) + ' / ' + numeral(samePool.trades24h.sells) : '—'],
        ['Sampled pool', samePool ? source(samePool.address) : '—'],
      ])}</div><div class="proof">Checked ${utc(data.asOf)} · CoinGecko Onchain API · Token risk indicators</div>`)}
      ${panel('Holder growth', '<div class="chart module-chart" id="holders-history"></div>', 'Indexed history · last 30 days')}
      </div><div class="module-stack">${panel('Holder distribution', '<div class="chart module-chart" id="holder-ring"></div>',
        'Share of supply · retrieved ' + utc(data.holdersObservedAt))}
      ${panel('Top holder addresses', holders.length ? table(['Address', 'Share'], holders.map((row) =>
        `<tr><td>${addressLink(row.address)}</td><td class="num">${percent(row.share)}</td></tr>`).join('')) : empty('Top holder data unavailable.'))}</div></div>
      <div class="module-grid module-grid-balanced">${panel('Recent token trades', activityTable(data.trades), 'Up to 20 indexed trades · retrieved ' + utc(data.tradesObservedAt))}
      ${panel('Top traders', data.traders?.length ? table(['Address', 'Buys / sells', 'Realized PnL'], data.traders.map((row) =>
        `<tr><td>${addressLink(row.address)}</td><td class="num">${numeral(row.buys)} / ${numeral(row.sells)}</td>
        <td class="num">${usd(row.realized)}</td></tr>`).join('')) : empty('Top trader data unavailable.'), 'CoinGecko indexed trader statistics')}</div>`;
      ring(host.querySelector('#holder-ring'), distribution, 'No holder distribution available.', 'risk');
      holderHistory(host.querySelector('#holders-history'), data.history);
    } catch (error) {
      if (host.isConnected && request === sequence) host.innerHTML = panel('Token analysis', empty(error.message));
    }
  }
  main.querySelector('form').onsubmit = (event) => { event.preventDefault(); void load(event.currentTarget.elements.mint.value.trim()); };
  if (state.pool?.mint) void load(state.pool.mint);
  else host.innerHTML = panel('Token analysis', empty('Choose a pool in the radar or enter a mint.'));
}
