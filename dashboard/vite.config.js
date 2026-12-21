import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// ApexCharts' tree-shaken entries (src/lib/charts.js). Vite's dependency
// pre-bundler would otherwise make a copy per entry, and a chart type
// registered on one copy is missing on the other.
const CHART_MODULES = [
  'apexcharts/core',
  'apexcharts/line',
  'apexcharts/area',
  'apexcharts/bar',
  'apexcharts/features/legend',
  'apexcharts/features/annotations',
  'vue3-apexcharts/core',
];

export default defineConfig({
  plugins: [vue()],
  optimizeDeps: { include: CHART_MODULES },
  // In development, /api/* is proxied to the local API server (server.js,
  // port 8080 by default). API_PORT overrides it, e.g. to run a second copy.
  server: {
    port: 8000,
    proxy: {
      '/api': {
        target: `http://localhost:${process.env.API_PORT || 8080}`,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: { apexcharts: CHART_MODULES },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
  },
});
