import { api } from './api.js';
import { ring } from './heatmap.js';
import { unmountChart } from './charts.js';
import { state, empty, panel, safe, scanLink, short, numeral, usd, utc, table, percent, signed, sign, metricStrip } from './state.js';

function alignment(data, sector) {
  const direction = state.market?.sectors.find((row) => row.name === sector);
  const match = data.sectors.find((row) => row.name === sector);
  const share = match?.share ?? (data.total > 0 ? 0 : null);
  const formattedShare = share > 0 && share < 0.01 ? '&lt;0.01%' : percent(share);
  if (!sector) return '';
  return metricStrip([
    ['Selected sector', safe(sector), 'From the current market snapshot'],
    ['Priced exposure', match ? usd(match.value) : data.total > 0 ? usd(0) : '—',
      formattedShare + ' of the priced wallet'],
    ['Market rotation', signed(direction?.delta, ' pp'), Number.isFinite(direction?.delta) ? utc(state.market.asOf)
      : 'Comparable market observation pending', sign(direction?.delta)],
  ]);
}

export function wallet(main, title) {
  main.innerHTML = title('Wallet Alignment', 'See which tracked Solana sectors your priced holdings are exposed to.') +
    panel('Solana wallet', `<div class="panel-pad"><form><label>Public wallet address<input name="owner" required value="${safe(state.wallet)}" placeholder="Paste a Solana address"></label><button class="button">Load portfolio</button><button type="button" class="button button-primary" id="phantom">Connect Phantom</button><button type="button" class="button" id="wallet-clear">Clear wallet</button></form><p class="muted">Read-only. Load a public address from Phantom, Solflare or another Solana wallet. CoinGecko and Solana RPC receive the address to retrieve positions.</p></div>`) +
    '<div class="module-stack module-result" id="wallet-result"></div>';
  const form = main.querySelector('form');
  const host = main.querySelector('#wallet-result');
  let sequence = 0;
  const clear = () => {
    sequence++;
    if (host.querySelector('.chart')) unmountChart(host.querySelector('.chart'));
    state.wallet = '';
    form.elements.owner.value = '';
    host.innerHTML = '<div class="wallet-place"><h2>Compare holdings with the market</h2><p>Connect Phantom or enter a public address to check which tracked sectors overlap with your wallet.</p></div>';
  };
  async function load(address) {
    const request = ++sequence;
    state.wallet = address;
    if (host.querySelector('.chart')) unmountChart(host.querySelector('.chart'));
    host.innerHTML = panel('Wallet positions', empty('Loading Solana balances…'));
    const path = '/wallet/' + encodeURIComponent(address);
    try {
      const data = await api(path);
      if (!host.isConnected || request !== sequence) return;
      const dynamics = new Map(state.market?.sectors.map((item) => [item.name, item.delta]));
      const comparisonSectors = [...new Set([...(state.market?.sectors ?? []).map((row) => row.name), ...data.sectors.map((row) => row.name)])];
      host.innerHTML = metricStrip([
        ['Priced wallet value', usd(data.total), 'Returned Solana positions with USD values'],
        ['Valuation coverage', numeral(data.priced) + ' / ' + numeral(data.positions.length), 'Priced positions / returned positions'],
        ['Indexed positions', numeral(data.totalHoldings), numeral(data.positions.length) + ' positions returned'],
      ]) + `<section class="panel"><div class="panel-head"><div><h2>Sector exposure</h2><p>Compare holdings with the same market snapshot</p></div>
        <select aria-label="Compare sector" id="wallet-sector"><option value="">Choose sector</option>${comparisonSectors.map((sector) =>
          `<option value="${safe(sector)}" ${sector === state.sector ? 'selected' : ''}>${safe(sector)}</option>`).join('')}</select>
        </div><div id="wallet-alignment"></div></section>
      <div class="module-grid">${panel('Wallet positions', data.positions.length ? table(
        ['Token', 'Amount', 'Value', '24h price', 'Sector', 'Rotation'], data.positions.map((row) =>
          `<tr><td>${row.mint ? `<a href="${scanLink('token', row.mint)}" target="_blank" rel="noopener noreferrer">${safe(row.symbol)}</a>` : safe(row.symbol)}</td>
          <td class="num">${numeral(row.amount)}</td><td class="num">${usd(row.value)}</td>
          <td class="num ${sign(row.priceChange)}">${signed(row.priceChange)}</td><td>${safe(row.sector)}</td>
          <td class="num ${sign(dynamics.get(row.sector))}">${signed(dynamics.get(row.sector), ' pp')}</td></tr>`).join(''))
          : empty('CoinGecko returned no Solana positions.'),
        'Token balances from the Solana Wallet API')}
      ${panel('Narrative allocation', '<div class="chart module-chart" id="wallet-ring"></div>', 'Share of positions with a USD valuation')}</div>
      <div class="proof module-proof">Balances observed ${utc(data.asOf)} · CoinGecko Wallet API ${data.rpcFallback ? '· native SOL from Solana RPC' : ''}
      · <a href="${scanLink('account', address)}" target="_blank" rel="noopener noreferrer">Wallet on Solscan ↗</a></div>
      <div id="wallet-activity">${panel('Wallet activity', empty('Loading indexed trades and PnL…'))}</div>`;
      const sector = host.querySelector('#wallet-sector');
      const result = host.querySelector('#wallet-alignment');
      const displaySector = () => { result.innerHTML = alignment(data, sector.value); };
      sector.onchange = displaySector;
      displaySector();
      ring(host.querySelector('#wallet-ring'), data.sectors.map((sector) => ({ name: sector.name, value: sector.value })), 'No positions with a USD valuation.');
      const history = await api(path + '/activity');
      if (!host.isConnected || request !== sequence) return;
      host.querySelector('#wallet-activity').innerHTML = panel('Wallet activity',
        metricStrip([['Realized PnL', usd(history.pnl?.realized), 'CoinGecko indexed trades', sign(history.pnl?.realized)],
          ['Unrealized PnL', usd(history.pnl?.unrealized), 'CoinGecko indexed positions', sign(history.pnl?.unrealized)]]) +
        (history.trades?.length ? table(['Time', 'Side', 'Value', 'Transaction'], history.trades.map((row) =>
          `<tr><td class="num">${utc(row.time)}</td><td>${safe(row.side)}</td><td class="num">${row.value == null ? '—' : usd(Number(row.value))}</td>
          <td>${row.hash ? `<a href="${scanLink('tx', row.hash)}" target="_blank" rel="noopener noreferrer">${safe(short(row.hash))} ↗</a>` : '—'}</td></tr>`).join(''))
          : empty('No recent indexed trades available.')), 'CoinGecko Wallet API · partial coverage');
    } catch (error) {
      if (!host.isConnected || request !== sequence) return;
      const activity = host.querySelector('#wallet-activity');
      if (activity) activity.innerHTML = panel('Wallet activity', empty(error.message));
      else host.innerHTML = panel('Wallet positions', empty(error.message));
    }
  }
  form.onsubmit = (event) => { event.preventDefault(); void load(form.elements.owner.value.trim()); };
  form.querySelector('#phantom').onclick = async () => {
    try {
      const provider = window.phantom?.solana;
      if (!provider?.isPhantom) throw new Error('Install Phantom in this browser or enter a public Solana address.');
      const connection = await provider.connect();
      if (!host.isConnected) return;
      form.elements.owner.value = connection.publicKey.toString();
      void load(form.elements.owner.value);
    } catch (error) { if (host.isConnected) host.innerHTML = panel('Wallet positions', empty(error.message)); }
  };
  form.querySelector('#wallet-clear').onclick = () => {
    clear();
    if (window.phantom?.solana?.isConnected) void window.phantom.solana.disconnect().catch(() => {});
  };
  if (state.wallet) void load(state.wallet);
  else clear();
}
