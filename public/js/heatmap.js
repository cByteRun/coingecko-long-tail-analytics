import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart, TreemapChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { chartEmpty, percent, signed, usd } from './state.js';
import { mountChart } from './charts.js';

echarts.use([BarChart, LineChart, PieChart, TreemapChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);

const palette = ['#a992f5', '#64dac0', '#6e9ade', '#f5b477', '#df88c5', '#aabe78'];
const base = { backgroundColor: 'transparent', textStyle: { color: '#aab3c6', fontFamily: 'Geist, sans-serif' },
  tooltip: { confine: true, renderMode: 'richText' } };

function display(node, option, onClick) {
  const chart = echarts.init(node);
  chart.setOption({ ...base, ...option });
  if (onClick) chart.on('click', onClick);
  const observer = new ResizeObserver(() => chart.resize());
  observer.observe(node);
  mountChart(node, () => { observer.disconnect(); chart.dispose(); });
}

export function sectorMap(node, sectors, select) {
  const shown = sectors.filter((item) => item.volume > 0);
  if (!shown.length) { node.innerHTML = chartEmpty('A market snapshot is needed to map sectors.'); return; }
  display(node, { tooltip: { ...base.tooltip, formatter: ({ data }) => data.name + ' · ' + usd(data.value) + '\nShare ' + percent(data.share) },
    series: [{
      type: 'treemap', left: 11, right: 11, top: 11, bottom: 11, roam: false, nodeClick: false,
      breadcrumb: { show: false }, label: {
        show: true, color: '#f2efff', fontWeight: 600, fontSize: 12, overflow: 'truncate',
        formatter: ({ data }) => data.name + '\n' + percent(data.share),
      },
      itemStyle: { borderColor: '#11141c', borderWidth: 2, gapWidth: 4, borderRadius: 5 },
      data: shown.map((item, index) => ({ name: item.name, value: item.volume, share: item.share,
        label: { show: item.share >= 16 },
        itemStyle: { color: item.delta > 0 ? '#235747' : item.delta < 0 ? '#583245'
          : item.name === 'Unclassified' ? '#37334f' : ['#403263', '#254b50', '#344c66', '#493553'][index % 4] } })),
    }],
  }, ({ name }) => select(name));
}

export function rotationChart(node, sectors) {
  const rows = sectors.filter((item) => Number.isFinite(item.delta));
  if (!rows.length) { node.innerHTML = chartEmpty('Two comparable observations are required for rotation.'); return; }
  display(node, {
    grid: { left: 110, right: 28, top: 15, bottom: 30 },
    xAxis: { type: 'value', axisLabel: { color: '#aab3c6', formatter: (x) => x + ' pp' }, splitLine: { lineStyle: { color: '#232836' } } },
    yAxis: { type: 'category', data: rows.map((x) => x.name), axisLabel: { color: '#aab3c6' } },
    tooltip: { ...base.tooltip, formatter: ({ name, value }) => name + ' ' + signed(value, ' pp') },
    series: [{ type: 'bar', data: rows.map((x) => ({ value: x.delta, itemStyle: { color: x.delta < 0 ? '#fa8da5' : '#62eac0' } })) }],
  });
}

export function ring(node, values, message, mode = 'allocation') {
  const rows = values.filter((item) => item.value > 0);
  if (!rows.length) { node.innerHTML = chartEmpty(message); return; }
  display(node, { color: palette, legend: { bottom: 8, textStyle: { color: '#aab3c6' } }, series: [{
    type: 'pie', radius: ['49%', '70%'], center: ['50%', '43%'], label: { show: false },
    itemStyle: { borderColor: '#11141c', borderWidth: 3, borderRadius: 3 }, data: rows,
  }], tooltip: { ...base.tooltip, formatter: ({ name, value }) => name + ': ' + (mode === 'risk' ? percent(value) : usd(value)) } });
}

export function holderHistory(node, history) {
  const data = history?.map(([time, count]) => [time, Number(count)]).filter((row) => Number.isFinite(row[1]));
  if (!data?.length) { node.innerHTML = chartEmpty('Holder history is unavailable for this token.'); return; }
  display(node, {
    grid: { left: 66, right: 22, top: 20, bottom: 32 },
    tooltip: { ...base.tooltip, trigger: 'axis' },
    xAxis: { type: 'time', axisLabel: { color: '#aab3c6' } },
    yAxis: { type: 'value', scale: true, axisLabel: { color: '#aab3c6' }, splitLine: { lineStyle: { color: '#232836' } } },
    series: [{ type: 'line', data, symbol: 'none', lineStyle: { color: '#b5a4ff' }, areaStyle: { color: '#b5a4ff34' } }],
  });
}
