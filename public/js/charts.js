import { chartEmpty, cssToken, usd } from './state.js';

const mounted = new Map();
export function clearCharts() {
  for (const destroy of mounted.values()) destroy();
  mounted.clear();
}

export function mountChart(node, destroy) {
  unmountChart(node);
  mounted.set(node, destroy);
}

export function unmountChart(node) {
  mounted.get(node)?.();
  mounted.delete(node);
}

const chartAsset = () => import('lightweight-charts');

export async function candleChart(node, feed, interval) {
  if (!feed?.candles?.length) {
    node.innerHTML = chartEmpty('No recorded candles for this interval.');
    return;
  }
  const { createChart, CandlestickSeries, HistogramSeries, CrosshairMode } = await chartAsset();
  if (!node.isConnected || node.dataset.interval !== interval) return;
  node.replaceChildren();
  const lineColor = cssToken('line');
  const upColor = cssToken('positive');
  const downColor = cssToken('negative');
  const volumeColor = cssToken('chart-volume');
  const chart = createChart(node, {
    autoSize: true,
    layout: { background: { color: cssToken('panel') }, textColor: cssToken('muted'), fontFamily: cssToken('sans'), attributionLogo: true },
    grid: { vertLines: { color: lineColor }, horzLines: { color: lineColor } },
    timeScale: { timeVisible: interval !== '1d', secondsVisible: false, borderColor: lineColor },
    rightPriceScale: { borderColor: lineColor, scaleMargins: { top: .1, bottom: .26 } },
    crosshair: { mode: CrosshairMode.Normal },
  });
  const values = chart.addSeries(CandlestickSeries, {
    upColor, downColor, borderVisible: false,
    wickUpColor: upColor, wickDownColor: downColor, priceFormat: { type: 'custom', formatter: (x) => usd(x, false) },
  });
  const volume = chart.addSeries(HistogramSeries, { priceScaleId: 'volume', priceFormat: { type: 'volume' }, lastValueVisible: false });
  volume.priceScale().applyOptions({ scaleMargins: { top: .8, bottom: 0 } });
  const prices = [];
  const volumes = [];
  let last;
  for (const [time, open, high, low, close, value] of feed.candles) {
    if (![time, open, high, low, close, value].every(Number.isFinite) || (last && time <= last)) continue;
    if (last && time - last > feed.step) {
      prices.push({ time: last + feed.step });
      volumes.push({ time: last + feed.step });
    }
    prices.push({ time, open, high, low, close });
    volumes.push({ time, value, color: volumeColor });
    last = time;
  }
  if (!prices.length) {
    chart.remove();
    node.innerHTML = chartEmpty('No valid candles for this interval.');
    return;
  }
  values.setData(prices);
  volume.setData(volumes);
  chart.timeScale().fitContent();
  mountChart(node, () => chart.remove());
}
