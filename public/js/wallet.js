import { api } from './api.js';
import { ring } from './heatmap.js';
import { unmountChart } from './charts.js';
import { state, detail, empty, panel, safe, scanLink, short, numeral, usd, utc, table, signed, sign } from './state.js';

export function wallet(main, title) {
  main.innerHTML = title('Wallet Alignment', 'Read Solana holdings and see their exposure to tracked sectors.') +
    panel('Solana wallet', `<div class="panel-pad"><form><label>Public wallet address<input name="owner" required value="${safe(state.wallet)}" placeholder="Paste a Solana address"></label><button class="button">Load portfolio</button><button type="button" class="button button-primary" id="phantom">Connect Phantom</button><button type="button" class="button" id="wallet-clear">Clear wallet</button></form><p class="muted">Read-only. Your public address is sent to CoinGecko and may be queried through Solana RPC. No transaction is requested.</p></div>`) +
    '<div class="stack" style="margin-top:14px" id="wallet-result"></div>';
  const form = main.querySelector('form');
  const host = main.querySelector('#wallet-result');
  let sequence = 0;
  const clear = () => {
    sequence++;
    if (host.querySelector('.chart')) unmountChart(host.querySelector('.chart'));
    state.wallet = '';
    form.elements.owner.value = '';
    host.innerHTML = panel('Wallet positions', empty('Connect Phantom or enter a public address.'));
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
      host.innerHTML = `<div class="page-grid">${panel('Wallet positions', data.positions.length ? table(
        ['Token', 'Amount', 'Value', 'Sector', 'Rotation'], data.positions.map((row) =>
          `<tr><td>${safe(row.symbol)}</td><td class="num">${numeral(row.amount)}</td><td class="num">${usd(row.value)}</td><td>${safe(row.sector)}</td>
          <td class="num ${sign(dynamics.get(row.sector))}">${signed(dynamics.get(row.sector), ' pp')}</td></tr>`).join(''))
          : empty('CoinGecko returned no Solana positions.'),
        usd(data.total) + ' priced value · ' + data.priced + ' / ' + data.positions.length + ' returned positions priced')}
      ${panel('Narrative allocation', '<div class="chart" id="wallet-ring"></div>', 'Share of positions with a USD valuation')}</div>
      <div class="proof">Balances observed ${utc(data.asOf)} · CoinGecko Wallet API ${data.rpcFallback ? '· native SOL from Solana RPC' : ''}</div>
      <div id="wallet-activity">${panel('Wallet activity', empty('Loading indexed trades and PnL…'))}</div>`;
      ring(host.querySelector('#wallet-ring'), data.sectors.map((sector) => ({ name: sector.name, value: sector.value })), 'No positions with a USD valuation.');
      const history = await api(path + '/activity');
      if (!host.isConnected || request !== sequence) return;
      host.querySelector('#wallet-activity').innerHTML = panel('Wallet activity',
        `<div class="panel-pad">${detail([['Realized PnL · indexed', usd(history.pnl?.realized)], ['Unrealized PnL · indexed', usd(history.pnl?.unrealized)]])}</div>` +
        (history.trades?.length ? table(['Time', 'Side', 'Value', 'Transaction'], history.trades.map((row) =>
          `<tr><td>${utc(row.time)}</td><td>${safe(row.side)}</td><td class="num">${row.value == null ? '—' : usd(Number(row.value))}</td>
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
