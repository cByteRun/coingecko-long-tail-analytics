import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart, TreemapChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { chartEmpty, cssToken, percent, signed, usd } from './state.js';
import { mountChart } from './charts.js';

echarts.use([BarChart, LineChart, PieChart, TreemapChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);

const tooltip = { confine: true, renderMode: 'richText' };

function display(node, option, onClick) {
  const chart = echarts.init(node);
  chart.setOption({
    backgroundColor: 'transparent',
    textStyle: { color: cssToken('text-secondary'), fontFamily: cssToken('font-sans') },
    ...option,
    tooltip: {
      ...tooltip,
      backgroundColor: cssToken('bg-surface-elevated'),
      borderColor: cssToken('border-control'),
      textStyle: { color: cssToken('text-primary'), fontFamily: cssToken('font-mono') },
      ...option.tooltip,
    },
  });
  if (onClick) chart.on('click', onClick);
  const observer = new ResizeObserver(() => chart.resize());
  observer.observe(node);
  mountChart(node, () => { observer.disconnect(); chart.dispose(); });
}

export function sectorMap(node, sectors, select) {
  const shown = sectors.filter((item) => item.volume > 0);
  if (!shown.length) { node.innerHTML = chartEmpty('A market snapshot is needed to map sectors.'); return; }
  const fills = { up: cssToken('data-positive-surface'), down: cssToken('data-negative-surface'), neutral: cssToken('bg-selection'), unclassified: cssToken('data-unclassified-surface') };
  display(node, { tooltip: { ...tooltip, formatter: ({ data }) => data.name + ' · ' + usd(data.value) + '\nShare ' + percent(data.share) +
    (Number.isFinite(data.delta) ? '\nRotation ' + signed(data.delta, ' pp') : '') },
    series: [{
      type: 'treemap', left: 11, right: 11, top: 11, bottom: 11, roam: false, nodeClick: false,
      breadcrumb: { show: false }, label: {
        show: true, color: cssToken('text-primary'), fontWeight: 600, fontSize: 12, overflow: 'truncate',
        formatter: ({ data }) => data.name + '\n' + percent(data.share),
      },
      itemStyle: { borderColor: cssToken('bg-surface'), borderWidth: 2, gapWidth: 4, borderRadius: 3 },
      data: shown.map((item) => ({ name: item.name, value: item.volume, share: item.share, delta: item.delta,
        label: { show: item.share >= 8 },
        itemStyle: { color: item.delta > 0 ? fills.up : item.delta < 0 ? fills.down
          : item.name === 'Unclassified' ? fills.unclassified : fills.neutral } })),
    }],
  }, ({ name }) => select(name));
}

export function rotationChart(node, sectors) {
  const rows = sectors.filter((item) => Number.isFinite(item.delta));
  if (!rows.length) { node.innerHTML = chartEmpty('Two comparable observations are required for rotation.'); return; }
  const upColor = cssToken('data-positive');
  const downColor = cssToken('data-negative');
  const axisColor = cssToken('text-secondary');
  display(node, {
    grid: { left: 110, right: 28, top: 15, bottom: 30 },
    xAxis: { type: 'value', axisLabel: { color: axisColor, fontFamily: cssToken('font-mono'), formatter: (x) => x + ' pp' }, splitLine: { lineStyle: { color: cssToken('border-subtle') } } },
    yAxis: { type: 'category', data: rows.map((x) => x.name), axisLabel: { color: axisColor } },
    tooltip: { ...tooltip, formatter: ({ name, value }) => name + ' ' + signed(value, ' pp') },
    series: [{ type: 'bar', data: rows.map((x) => ({ value: x.delta, itemStyle: { color: x.delta < 0 ? downColor : upColor } })) }],
  });
}

export function ring(node, values, message, mode = 'allocation') {
  const rows = values.filter((item) => item.value > 0);
  if (!rows.length) { node.innerHTML = chartEmpty(message); return; }
  const palette = Array.from({ length: 6 }, (_, index) => cssToken('series-' + (index + 1)));
  display(node, { color: palette, legend: { bottom: 8, textStyle: { color: cssToken('text-secondary') } }, series: [{
    type: 'pie', radius: ['49%', '70%'], center: ['50%', '43%'], label: { show: false },
    itemStyle: { borderColor: cssToken('bg-surface'), borderWidth: 3, borderRadius: 3 }, data: rows,
  }], tooltip: { ...tooltip, formatter: ({ name, value }) => name + ': ' + (mode === 'risk' ? percent(value) : usd(value)) } });
}

export function holderHistory(node, history) {
  const data = history?.map(([time, count]) => [time, Number(count)]).filter((row) => Number.isFinite(row[1]));
  if (!data?.length) { node.innerHTML = chartEmpty('Holder history is unavailable for this token.'); return; }
  const axisColor = cssToken('text-secondary');
  const axisLabel = { color: axisColor, fontFamily: cssToken('font-mono') };
  display(node, {
    grid: { left: 66, right: 22, top: 20, bottom: 32 },
    tooltip: { ...tooltip, trigger: 'axis' },
    xAxis: { type: 'time', axisLabel },
    yAxis: { type: 'value', scale: true, axisLabel, splitLine: { lineStyle: { color: cssToken('border-subtle') } } },
    series: [{ type: 'line', data, symbol: 'none', lineStyle: { color: cssToken('accent-secondary') } }],
  });
}
