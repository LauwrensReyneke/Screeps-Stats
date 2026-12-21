// The one ApexCharts the app ships. vue3-apexcharts' default entry bundles
// its own server-side copy of ApexCharts beside the one it imports (two copies,
// about 1.1 MB); its `core` entry takes `apexcharts/core`, the bare class, so
// only the chart types and features registered here are built in.
//
// In use: line, area and bar charts (`type` on every <ApexChart>), legends,
// and annotations (thresholds and the event marks every time chart carries).
// A new chart type or feature must be added here and to vite.config.js
// (optimizeDeps), or ApexCharts throws "chart type X is not registered".
import 'apexcharts/line';
import 'apexcharts/area';
import 'apexcharts/bar';
import 'apexcharts/features/legend';
import 'apexcharts/features/annotations';
import ApexChart from 'vue3-apexcharts/core';

export const CHART_MODULES = [
  'apexcharts/core',
  'apexcharts/line',
  'apexcharts/area',
  'apexcharts/bar',
  'apexcharts/features/legend',
  'apexcharts/features/annotations',
];

export default ApexChart;
