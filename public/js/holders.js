import { api } from './api.js';
import { ring, holderHistory } from './heatmap.js';
import { unmountChart } from './charts.js';
import { state, detail, empty, panel, percent, safe, scanLink, short, numeral, usd, utc, table } from './state.js';

const addressLink = (address, type = 'account') => address
  ? `<a href="${scanLink(type, address)}" target="_blank" rel="noopener noreferrer">${safe(short(address))} ↗</a>` : '—';
const flag = (value) => value === null ? 'Unavailable' : typeof value === 'boolean' ? (value ? 'Present' : 'Absent') : safe(value);

function activityTable(rows) {
  if (!rows?.length) return empty(rows ? 'No recent trades returned.' : 'Recent trade data unavailable.');
  return table(['Time', 'Side', 'Value'], rows.map((row) => `<tr><td>${utc(row.time)}</td><td>${safe(row.side)}</td><td class="num">${usd(Number(row.value))}</td></tr>`).join(''));
}

export function intelligence(main, title) {
  main.innerHTML = title('Risk & Holders X-Ray', 'Inspect Solana token signals and their source coverage.') +
    panel('Inspect a mint', `<div class="panel-pad"><form><label>Solana token mint<input name="mint" required value="${safe(state.pool?.mint)}" placeholder="Paste a token mint"></label><button class="button button-primary">Inspect token</button></form></div>`) +
    '<div id="xray-results" class="stack" style="margin-top:14px"></div>';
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
      const age = samePool?.createdAt ? (Date.now() - Date.parse(samePool.createdAt)) / 86400000 : null;
      host.innerHTML = `<div class="page-grid"><div class="stack">
      ${panel(safe(data.name ?? 'Token indicators'), `<div class="panel-pad">${detail([
        ['Mint', addressLink(mint, 'token')], ['Token price', usd(data.price, false)], ['Indexed DEX liquidity', usd(data.reserve)],
        ['Mint authority', flag(data.mintAuthority)], ['Freeze authority', flag(data.freezeAuthority)],
        ['Sampled pool age', Number.isFinite(age) ? age.toFixed(1) + ' days' : '—'],
        ['Pool buys / sells · 24h', samePool ? numeral(samePool.trades24h.buys) + ' / ' + numeral(samePool.trades24h.sells) : '—'],
        ['Holder concentration', percent(data.concentration) + ' · ' + data.coverage + ' measured addresses'],
      ])}</div><div class="proof">Observed ${utc(data.asOf)} · CoinGecko Onchain API · Indicators only</div>`)}
      ${panel('Holder growth', '<div class="chart" id="holders-history"></div>', '30-day indexed history')}
      </div><div class="stack">${panel('Holder distribution', '<div class="chart" id="holder-ring"></div>', 'Share of total supply by address')}
      ${panel('Top holder addresses', holders.length ? table(['Address', 'Share'], holders.map((row) =>
        `<tr><td>${addressLink(row.address)}</td><td class="num">${percent(row.share)}</td></tr>`).join('')) : empty('Top holder data unavailable.'))}</div></div>
      <div class="page-grid">${panel('Recent token trades', activityTable(data.trades), 'Recent indexed trades · up to 20')}
      ${panel('Top traders', data.traders?.length ? table(['Address', 'Trades'], data.traders.map((row) =>
        `<tr><td>${addressLink(row.address)}</td><td class="num">${numeral(Number(row.tradeCount))}</td></tr>`).join('')) : empty('Top trader data unavailable.'))}</div>`;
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
