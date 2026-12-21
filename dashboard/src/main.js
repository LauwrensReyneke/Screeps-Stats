import { createApp } from 'vue';
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import App from './App.vue';
import './styles.css';

// Charts are imported where they are drawn, from lib/charts.js (one copy of
// ApexCharts, only the chart types in use).
createApp(App)
  .component('font-awesome-icon', FontAwesomeIcon)
  .mount('#app');
