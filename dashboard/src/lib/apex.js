// ApexCharts defaults: Inter, no toolbar, a solid hairline grid on the value
// axis only. Every chart starts from base() so they read as one system.
//
// Colour: a single-measure chart is the accent. Several series take the
// categorical slots below in fixed order (validated for colour-vision
// deficiency, light and dark steps chosen separately). Status colours are
// reserved for state and never used as a series.

import { computed, ref } from 'vue';
import { isDark } from './theme.js';

// What happened on the time axis (lib/events.js): settings changed, rebuild
// stages, levels. Every datetime chart built from base() marks them, so a
// change sits beside what followed it. App sets these.
export const chartEvents = ref([]);

/**
 * A number per options object, for keying charts in a group (chart.group).
 * ApexCharts' updateOptions applies the new options to every chart in the
 * group, so the CPU chart took the bucket chart's axis and the bucket chart
 * the CPU limits. Keyed on this, a grouped chart is rebuilt when its options
 * change (stableOptions makes a new object only then) and never updated.
 */
const _ids = new WeakMap();
let _nextId = 0;
export function idOf(obj) {
  if (!obj || typeof obj !== 'object') return 0;
  if (!_ids.has(obj)) _ids.set(obj, ++_nextId);
  return _ids.get(obj);
}
// Event marks stay neutral: the label says what happened, not the colour.
// A deploy is the accent: it is the change most worth reading a chart against.
const EVENT_COLOR = { deploy: '#2a78d6', setting: '#71717a', rebuild: '#a1a1aa', level: '#a1a1aa' };
const MAX_MARKS = 12;

// Events close together share one mark: stacked vertical labels are
// unreadable. The mark keeps the first label and counts the rest.
const CLUSTER_MS = 45 * 60_000;
function clustered(list) {
  const out = [];
  for (const e of [...list].sort((a, b) => a.ts - b.ts)) {
    const last = out.at(-1);
    if (last && e.ts - last.ts <= CLUSTER_MS) { last.more += 1; continue; }
    out.push({ ...e, more: 0 });
  }
  return out;
}

function eventAnnotations(c, labels = true) {
  // Deploys are never folded into another mark: each one stands alone.
  const deploys = chartEvents.value.filter((e) => e.kind === 'deploy').map((e) => ({ ...e, more: 0 }));
  const others = clustered(chartEvents.value.filter((e) => e.kind !== 'deploy'));
  const ev = [...others, ...deploys].sort((a, b) => a.ts - b.ts).slice(-MAX_MARKS);
  return ev.map((e) => ({
    x: e.ts,
    borderColor: EVENT_COLOR[e.kind] || '#94a3b8',
    strokeDashArray: e.kind === 'deploy' ? 3 : 0,
    opacity: e.kind === 'deploy' ? 0.85 : 0.5,
    label: !labels ? { text: '' } : {
      text: `${e.label.length > 26 ? `${e.label.slice(0, 25)}…` : e.label}${e.more ? ` +${e.more}` : ''}`,
      orientation: 'vertical',
      borderWidth: 0,
      offsetY: -4,
      style: { background: 'transparent', color: c.fore, fontSize: '11px', fontWeight: 500, fontFamily: FONT },
    },
  }));
}

export const FONT = "'Inter Variable', Inter, ui-sans-serif, system-ui, sans-serif";
export const MONO = "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, monospace";

// Categorical slots, light and dark steps (fixed order: never cycled, never
// assigned by rank).
const SERIES_LIGHT = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
const SERIES_DARK = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#0ca30c', '#9085e9', '#e66767'];

// Named colours the panels pick from. The old names stay so every panel keeps
// working: indigo/sky/violet are the accent, the others are slots or states.
export const PALETTE = {
  indigo: '#2a78d6',
  sky: '#2a78d6',
  violet: '#2a78d6',
  emerald: '#10b981',
  amber: '#f59e0b',
  rose: '#e5484d',
  teal: '#1baf7a',
  orange: '#eb6834',
  slate: '#71717a',
  grid: '#efeff1',
  muted: '#a1a1aa',
};

// Chart chrome by theme: axis text, grid lines, data-label ink. Read inside
// option builders, so a theme switch rebuilds them.
export function chrome() {
  return isDark.value
    ? { fore: '#8b8b94', grid: '#1f1f23', ink: '#e2e2e6', tooltip: 'dark' }
    : { fore: PALETTE.slate, grid: PALETTE.grid, ink: '#27272a', tooltip: 'light' };
}

// State colours for gauges, matching the meters: the fill carries the state,
// the track is a lighter step of the same ramp (in dark mode, the fill mixed
// into the card surface, as tailwind.config.js does for the tints).
const STATUS_RAMP = {
  neutral: { fill: '#2a78d6', light: '#dbeafe' },
  good: { fill: '#10b981', light: '#d1fae5' },
  warning: { fill: '#f59e0b', light: '#fef3c7' },
  critical: { fill: '#f43f5e', light: '#ffe4e6' },
};
const DARK_SURFACE = '#111113';

function mix(hex, base, a) {
  const p = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const x = p(hex);
  const y = p(base);
  return `#${x.map((v, i) => Math.round(v * a + y[i] * (1 - a)).toString(16).padStart(2, '0')).join('')}`;
}

export function statusColors(status) {
  const r = STATUS_RAMP[status] || STATUS_RAMP.neutral;
  return { fill: r.fill, track: isDark.value ? mix(r.fill, DARK_SURFACE, 0.2) : r.light };
}

// The categorical slots for the current theme, then neutral grey for an
// "Other" fold. Read when a chart is built (a theme switch rebuilds charts).
export const seriesColors = () => [...(isDark.value ? SERIES_DARK : SERIES_LIGHT), '#a1a1aa'];

function merge(target, source) {
  for (const [k, v] of Object.entries(source || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object') {
      target[k] = merge({ ...target[k] }, v);
    } else {
      target[k] = v;
    }
  }
  return target;
}

export function base(overrides = {}) {
  const c = chrome();
  // eventLabels: false keeps the event lines but drops their labels (small charts).
  const { eventLabels = true, ...rest } = overrides;
  overrides = rest;
  const out = merge({
    chart: {
      fontFamily: FONT,
      foreColor: c.fore,
      toolbar: { show: false },
      zoom: { enabled: false },
      // First draw eases in; a refresh morphs the data in place
      // (dynamicAnimation) instead of redrawing the chart from zero.
      animations: {
        enabled: true,
        easing: 'easeinout',
        speed: 420,
        animateGradually: { enabled: false },
        dynamicAnimation: { enabled: true, speed: 500 },
      },
      background: 'transparent',
    },
    colors: seriesColors(),
    // Value-axis lines only, solid hairlines; no vertical rules.
    grid: { borderColor: c.grid, strokeDashArray: 0, xaxis: { lines: { show: false } }, yaxis: { lines: { show: true } }, padding: { left: 6, right: 6 } },
    dataLabels: { enabled: false },
    // Smooth, but never past the data: monotone cubic bends between samples
    // without overshooting them (a spline drew dips below zero and peaks
    // that never happened, lib/smooth.js). Discrete series, a balance that
    // moves trade by trade or a count, pass curve: 'stepline'.
    stroke: { width: 2, curve: 'monotoneCubic' },
    legend: {
      position: 'top',
      horizontalAlign: 'left',
      fontSize: '12px',
      fontWeight: 500,
      markers: { size: 4, shape: 'circle' },
      itemMargin: { horizontal: 8 },
    },
    xaxis: {
      type: 'datetime',
      labels: { datetimeUTC: false, style: { fontSize: '11px' } },
      axisBorder: { show: false },
      axisTicks: { show: false },
      tooltip: { enabled: false },
    },
    yaxis: { labels: { style: { fontSize: '11px' } } },
    tooltip: { theme: c.tooltip, x: { format: 'dd MMM HH:mm' }, style: { fontFamily: FONT, fontSize: '12px' } },
    fill: { opacity: 1 },
  }, overrides);
  // Time charts mark what happened (chartEvents), after their own annotations.
  if (out.xaxis?.type === 'datetime' && !out.chart?.sparkline?.enabled && chartEvents.value.length) {
    const own = out.annotations?.xaxis || [];
    out.annotations = { ...(out.annotations || {}), xaxis: [...own, ...eventAnnotations(c, eventLabels)] };
  }
  return out;
}

export function sparkline(color) {
  return {
    chart: { type: 'area', sparkline: { enabled: true }, fontFamily: FONT, animations: { enabled: false } },
    stroke: { width: 1.5, curve: 'monotoneCubic' },
    colors: [color],
    fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.12, opacityTo: 0, stops: [0, 100] } },
    tooltip: { enabled: false },
  };
}

/**
 * Chart options that keep their identity until their content changes.
 *
 * Options built in a computed() come out as a new object on every refresh
 * (the history array changed, so everything derived from it re-ran), and
 * vue3-apexcharts answers a new options object with updateOptions(): the
 * whole chart re-renders and replays its entry animation once a minute.
 * Comparing a serialised signature (formatters by their source) returns the
 * previous object when nothing changed, so a refresh only animates the data.
 */
export function stableOptions(build) {
  let prev = null;
  let prevSig = null;
  return computed(() => {
    const next = build();
    const sig = JSON.stringify(next, (_, v) => (typeof v === 'function' ? v.toString() : v));
    if (sig === prevSig) return prev;
    prevSig = sig;
    prev = next;
    return next;
  });
}

export { niceBounds } from './scale.js';
