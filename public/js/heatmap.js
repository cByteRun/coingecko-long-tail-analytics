import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart, TreemapChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { hierarchy, treemap } from 'd3-hierarchy';
import { chartEmpty, color, percent, signed, usd, safe } from './state.js';
import { mountChart } from './charts.js';

echarts.use([BarChart, LineChart, PieChart, TreemapChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);

const tooltip = { confine: true, renderMode: 'richText' };

function display(node, option, onClick) {
  const chart = echarts.init(node);
  chart.setOption({
    backgroundColor: 'transparent',
    textStyle: { color: color('sub'), fontFamily: 'Geist, sans-serif' },
    tooltip,
    ...option,
  });
  if (onClick) chart.on('click', onClick);
  const observer = new ResizeObserver(() => chart.resize());
  observer.observe(node);
  mountChart(node, () => { observer.disconnect(); chart.dispose(); });
}

export function sectorMap(node, sectors, select) {
  const shown = sectors.filter((item) => item.volume > 0);
  if (!shown.length) { node.innerHTML = chartEmpty('A market snapshot is needed to map sectors.'); return; }
  const fills = { up: color('positive-bg'), down: color('negative-bg'), neutral: color('series-5'), unclassified: color('series-6') };
  display(node, { tooltip: { ...tooltip, formatter: ({ data }) => data.name + ' · ' + usd(data.value) + '\nShare ' + percent(data.share) +
    (Number.isFinite(data.delta) ? '\nRotation ' + signed(data.delta, ' pp') : '') },
    series: [{
      type: 'treemap', left: 11, right: 11, top: 11, bottom: 11, roam: false, nodeClick: false,
      breadcrumb: { show: false }, label: {
        show: true, color: color('text'), fontWeight: 600, fontSize: 12, overflow: 'truncate',
        formatter: ({ data }) => data.name + '\n' + percent(data.share),
      },
      itemStyle: { borderColor: color('panel'), borderWidth: 2, gapWidth: 4, borderRadius: 3 },
      data: shown.map((item) => ({ name: item.name, value: item.volume, share: item.share, delta: item.delta,
        label: { show: item.share >= 16 },
        itemStyle: { color: item.delta > 0 ? fills.up : item.delta < 0 ? fills.down
          : item.name === 'Unclassified' ? fills.unclassified : fills.neutral } })),
    }],
  }, ({ name }) => select(name));
}

export function rotationChart(node, sectors) {
  const rows = sectors.filter((item) => Number.isFinite(item.delta));
  if (!rows.length) { node.innerHTML = chartEmpty('Two comparable observations are required for rotation.'); return; }
  const upColor = color('positive');
  const downColor = color('negative');
  const axisColor = color('sub');
  display(node, {
    grid: { left: 110, right: 28, top: 15, bottom: 30 },
    xAxis: { type: 'value', axisLabel: { color: axisColor, formatter: (x) => x + ' pp' }, splitLine: { lineStyle: { color: color('line') } } },
    yAxis: { type: 'category', data: rows.map((x) => x.name), axisLabel: { color: axisColor } },
    tooltip: { ...tooltip, formatter: ({ name, value }) => name + ' ' + signed(value, ' pp') },
    series: [{ type: 'bar', data: rows.map((x) => ({ value: x.delta, itemStyle: { color: x.delta < 0 ? downColor : upColor } })) }],
  });
}

export function ring(node, values, message, mode = 'allocation') {
  const rows = values.filter((item) => item.value > 0);
  if (!rows.length) { node.innerHTML = chartEmpty(message); return; }
  const palette = Array.from({ length: 6 }, (_, index) => color('series-' + (index + 1)));
  display(node, { color: palette, legend: { bottom: 8, textStyle: { color: color('sub') } }, series: [{
    type: 'pie', radius: ['49%', '70%'], center: ['50%', '43%'], label: { show: false },
    itemStyle: { borderColor: color('panel'), borderWidth: 3, borderRadius: 3 }, data: rows,
  }], tooltip: { ...tooltip, formatter: ({ name, value }) => name + ': ' + (mode === 'risk' ? percent(value) : usd(value)) } });
}

export function holderHistory(node, history) {
  const data = history?.map(([time, count]) => [time, Number(count)]).filter((row) => Number.isFinite(row[1]));
  if (!data?.length) { node.innerHTML = chartEmpty('Holder history is unavailable for this token.'); return; }
  const axisColor = color('sub');
  display(node, {
    grid: { left: 66, right: 22, top: 20, bottom: 32 },
    tooltip: { ...tooltip, trigger: 'axis' },
    xAxis: { type: 'time', axisLabel: { color: axisColor } },
    yAxis: { type: 'value', scale: true, axisLabel: { color: axisColor }, splitLine: { lineStyle: { color: color('line') } } },
    series: [{ type: 'line', data, symbol: 'none', lineStyle: { color: color('accent') } }],
  });
}

const marketColors = ['#a678ff', '#ffb14f', '#48c9ae', '#ef658d', '#75a9fe', '#d2cf64', '#54c5df', '#ed83e3'];

export function basketChart(node, tokens, hours) {
  const groups = new Map();
  for (const token of tokens) {
    const prices = token.prices.slice(-hours);
    if (prices.length !== hours || prices.some((price) => !(price > 0))) continue;
    if (!groups.has(token.group)) groups.set(token.group, []);
    groups.get(token.group).push(prices);
  }
  if (!groups.size) { node.innerHTML = chartEmpty('Refresh data to load CoinGecko token price history.'); return; }
  const series = [...groups].map(([name, members]) => ({
    name, type: 'line', symbol: 'none', lineStyle: { width: 1.8 }, emphasis: { focus: 'series' },
    data: members[0].map((_, i) => members.reduce((sum, prices) => sum + (prices[i] / prices[0] - 1) * 100, 0) / members.length),
  }));
  display(node, {
    color: marketColors, grid: { left: 10, right: 55, top: 12, bottom: 59 },
    legend: { type: 'scroll', bottom: 4, left: 4, right: 6, icon: 'roundRect', itemHeight: 7, itemWidth: 9,
      textStyle: { color: '#c8c3d5', fontSize: 11 }, pageTextStyle: { color: '#c8c3d5' }, pageIconColor: '#a678ff' },
    tooltip: { ...tooltip, trigger: 'axis', backgroundColor: '#252131', textStyle: { color: '#fff' },
      valueFormatter: (value) => signed(value) },
    xAxis: { type: 'category', boundaryGap: false, data: Array.from({ length: hours }, (_, i) => i === hours - 1 ? 'Latest' : '−' + (hours - i - 1) + 'h'),
      axisTick: { show: false }, axisLine: { show: false }, axisLabel: { interval: Math.max(1, Math.floor(hours / 4) - 1), color: '#90899e' },
      splitLine: { show: true, lineStyle: { color: '#292337' } } },
    yAxis: { type: 'value', position: 'right', splitNumber: 5, axisLabel: { color: '#b1a9bf', formatter: (v) => v + '%' },
      splitLine: { lineStyle: { color: '#292337' } } }, series,
  });
}

export function marketMap(node, tokens, metric, scaled, select) {
  const rows = tokens.filter((token) => token[metric] > 0);
  if (!rows.length) { node.innerHTML = chartEmpty('No token market values in this snapshot.'); return; }
  const root = hierarchy({ children: rows }).sum((token) => {
    const value = token[metric] ?? 0;
    return scaled ? Math.cbrt(value) : value;
  }).sort((a, b) => b.value - a.value);
  const leaves = root.leaves();
  const buttons = leaves.map(({ data: token }) => {
    const tile = document.createElement('button');
    const change = token.change;
    tile.className = 'market-tile';
    tile.dataset.tone = !Number.isFinite(change) || Math.abs(change) < 0.1 ? 'neutral'
      : change > 0 ? (change > 4 ? 'gain-strong' : 'gain') : (change < -4 ? 'loss-strong' : 'loss');
    tile.title = token.name + ' · ' + (metric === 'cap' ? 'Market cap ' : '24h volume ') + usd(token[metric]) + ' · 24h ' + signed(change);
    tile.setAttribute('aria-label', 'Filter ' + tile.title);
    tile.innerHTML = `<img alt="" class="token-logo" src="/tokens/${encodeURIComponent(token.id)}.png">
      <strong>${safe(token.symbol)}</strong><small>${usd(token[metric])}</small><small>${signed(change)}</small>`;
    tile.onclick = () => select(token);
    node.append(tile);
    return tile;
  });
  function layout() {
    treemap().size([node.clientWidth, node.clientHeight]).paddingInner(2).round(true)(root);
    leaves.forEach(({ x0, x1, y0, y1 }, i) => {
      const tile = buttons[i], width = x1 - x0, height = y1 - y0;
      Object.assign(tile.style, { left: x0 + 'px', top: y0 + 'px', width: width + 'px', height: height + 'px' });
      tile.dataset.compact = width < 53 || height < 65 ? 'symbol' : height < 85 ? 'numbers' : 'full';
    });
  }
  layout();
  const observer = new ResizeObserver(layout);
  observer.observe(node);
  mountChart(node, () => observer.disconnect());
}
