<template>
  <!-- A grid of rows × columns, each cell coloured by its value:
       sequential  the accent, light (low) to strong (high), for every metric;
       diverging   red below zero, blue above, neutral at zero (red and green
                   are one colour to a colour-blind reader);
       status      good / warning / critical, with the value printed.
       Every cell carries its value as text (title, and printed when there is
       room), so the colour is never the only way to read it. -->
  <div ref="rootEl" class="relative" @mouseleave="hover = null">
    <!-- The same numbers as a plainer chart: lines over time, bars of a
         breakdown, or a list of what is wrong. Remembered per chart. -->
    <div v-if="alt" class="mb-2 flex items-center justify-end gap-2">
      <span class="text-xs text-slate-500">Show as</span>
      <TabSwitch v-model="mode" :tabs="[{ key: 'heatmap', label: 'Heatmap' }, { key: alt, label: ALT_LABEL[alt] }]" />
    </div>

    <!-- ── Lines: one small line per row, its value now and its change ──── -->
    <ul v-if="mode === 'lines'" class="flex flex-col divide-y divide-slate-200" :aria-label="`${label} as lines`">
      <li class="grid items-end gap-3 pb-1 text-xs text-slate-500" :style="{ gridTemplateColumns: linesGrid }">
        <span></span><span>{{ cols[0]?.title || cols[0]?.label }} → {{ cols.at(-1)?.title || cols.at(-1)?.label }}</span>
        <span class="text-right">Now</span><span class="text-right">{{ scale === 'diverging' ? 'Net' : 'Change' }}</span>
      </li>
      <li v-for="(r, i) in rows" :key="r.key" class="grid items-center gap-3 py-1" :style="{ gridTemplateColumns: linesGrid }">
        <button v-if="rowClick" type="button" class="min-w-0 truncate text-left text-xs font-medium text-slate-800 hover:text-slate-900" :class="isRoom(r.label) ? 'font-mono text-2xs' : ''" @click="$emit('row', r.key)">
          {{ r.label }}<span v-if="r.sub" class="ml-1 text-2xs font-semibold text-slate-400">{{ r.sub }}</span>
        </button>
        <span v-else class="min-w-0 truncate text-xs font-medium text-slate-800" :class="isRoom(r.label) ? 'font-mono text-2xs' : ''">{{ r.label }}<span v-if="r.sub" class="ml-1 text-2xs font-semibold text-slate-400">{{ r.sub }}</span></span>
        <svg viewBox="0 0 100 28" preserveAspectRatio="none" class="h-8 w-full overflow-visible" role="img" :aria-label="`${r.label}: ${lineSummary(i)}`">
          <line v-if="lineZero !== null" x1="0" x2="100" :y1="lineZero" :y2="lineZero" class="stroke-slate-300" stroke-width="1" vector-effect="non-scaling-stroke" stroke-dasharray="2 2" />
          <path v-if="linePoints(i)" :d="monotonePath(parsePolyline(linePoints(i)))" fill="none" stroke-width="1.75" vector-effect="non-scaling-stroke" stroke-linejoin="round" :style="{ stroke: `rgb(var(--c-${seqHue(hue)}-500))` }" />
        </svg>
        <span class="text-right text-xs font-medium tabular-nums text-slate-900">{{ lineNow(i) }}</span>
        <span class="text-right text-xs font-medium tabular-nums" :class="changeClass(i)">{{ lineChange(i) }}</span>
      </li>
    </ul>

    <!-- ── Bars: each row's breakdown as one stacked bar, one scale ──────── -->
    <div v-else-if="mode === 'bars'" :aria-label="`${label} as bars`">
      <ul class="flex flex-col gap-1.5">
        <li v-for="(r, i) in rows" :key="r.key" class="grid items-center gap-3" :style="{ gridTemplateColumns: `${labelWidth} 1fr 4.5rem` }">
          <button v-if="rowClick" type="button" class="min-w-0 truncate text-left text-xs font-medium text-slate-800 hover:text-slate-900" :class="isRoom(r.label) ? 'font-mono text-2xs' : ''" @click="$emit('row', r.key)">
            {{ r.label }}<span v-if="r.sub" class="ml-1 text-2xs font-semibold text-slate-400">{{ r.sub }}</span>
          </button>
          <span v-else class="min-w-0 truncate text-xs font-medium text-slate-800" :class="isRoom(r.label) ? 'font-mono text-2xs' : ''">{{ r.label }}</span>
          <span class="flex h-4 w-full gap-[2px] overflow-hidden rounded" :title="barTitle(i)">
            <span v-for="seg in barSegs(i)" :key="seg.key" class="h-full first:rounded-l last:rounded-r" :style="{ width: `${(seg.v / barMax) * 100}%`, background: seg.color }"></span>
          </span>
          <span class="text-right text-xs font-medium tabular-nums text-slate-900">{{ format(barTotal(i)) }}</span>
        </li>
      </ul>
      <ul class="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-2xs text-slate-500">
        <li v-for="g in barGroups" :key="g.key" class="flex items-center gap-1.5"><span class="size-2.5 rounded-sm" :style="{ background: g.color }"></span>{{ g.label }}</li>
      </ul>
    </div>

    <!-- ── List: what is not OK, room by room, in words ─────────────────── -->
    <div v-else-if="mode === 'list'" :aria-label="`${label} as a list`">
      <ul class="flex flex-col divide-y divide-slate-200">
        <li v-for="x in listRows.flagged" :key="x.row.key" class="flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5">
          <button type="button" class="w-24 shrink-0 truncate text-left font-mono text-xs font-medium text-slate-900 hover:text-slate-600" @click="$emit('row', x.row.key)">{{ x.row.label }}</button>
          <span v-for="c in x.cells" :key="c.col" class="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium" :class="c.status === 'critical' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'" :title="c.note || ''">
            {{ c.col }} {{ c.text }}<span v-if="c.note" class="font-semibold opacity-75">· {{ c.note }}</span>
          </span>
        </li>
        <li v-if="!listRows.flagged.length" class="py-2 text-sm text-slate-500">Nothing out of line.</li>
      </ul>
      <p v-if="listRows.fine.length" class="mt-2 text-xs text-slate-500">
        <span class="font-medium text-slate-700">All fine:</span> {{ listRows.fine.map((r) => r.label).join(', ') }}
      </p>
    </div>

    <template v-else>
    <!-- A grid: one tab stop (the cell last visited), arrow keys move
         between cells, Home/End to a row's ends, and the focused cell shows
         its card as hovering does. Rows are display: contents, so the cells
         stay on the one CSS grid. -->
    <div
      ref="gridEl" class="grid gap-[2px]" :style="{ gridTemplateColumns: `${labelWidth} repeat(${cols.length}, minmax(0, 1fr))` }"
      role="grid" :aria-label="label" :aria-rowcount="rows.length + 1" :aria-colcount="cols.length + 1"
      @keydown="onGridKey"
    >
      <div role="row" class="contents">
        <div role="columnheader"></div>
        <div
          v-for="(c, j) in cols" :key="`h${c.key}`" role="columnheader"
          class="whitespace-nowrap pb-1 text-xs text-slate-500"
          :class="[headAlign, headEvery > 1 ? 'overflow-visible' : 'truncate']"
          :title="c.title || c.label"
        >{{ showHead(j) ? c.label : '' }}</div>
      </div>

      <div v-for="(r, i) in rows" :key="r.key" role="row" class="contents">
        <div role="rowheader" class="flex min-w-0 items-center pr-2" :style="{ height: cellHeight }">
          <button
            v-if="r.clickable !== false && rowClick" type="button"
            class="min-w-0 truncate text-left text-xs font-medium text-slate-800 hover:text-slate-900" :class="isRoom(r.label) ? 'font-mono text-2xs' : ''"
            @click="$emit('row', r.key)"
          >{{ r.label }}<span v-if="r.sub" class="ml-1 text-2xs font-semibold text-slate-400">{{ r.sub }}</span></button>
          <span v-else class="min-w-0 truncate text-xs font-medium text-slate-800" :class="isRoom(r.label) ? 'font-mono text-2xs' : ''">{{ r.label }}<span v-if="r.sub" class="ml-1 text-2xs font-semibold text-slate-400">{{ r.sub }}</span></span>
        </div>
        <div
          v-for="(c, j) in cols" :key="`${r.key}-${c.key}`" role="gridcell"
          :data-cell="`${i}:${j}`" :tabindex="i === cursor.i && j === cursor.j ? 0 : -1"
          class="flex min-w-0 items-center justify-center overflow-hidden rounded-[3px] text-2xs font-medium tabular-nums transition-[outline] duration-75 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500"
          :class="[hover && hover.i === i && hover.j === j ? 'outline outline-2 outline-slate-500' : '', cellText(cell(i, j))]"
          :style="{ height: cellHeight, background: color(cell(i, j)) }"
          :aria-label="`${r.label}, ${c.title || c.label}: ${describe(cell(i, j))}`"
          @mouseenter="(e) => onEnter(e, i, j)"
          @focus="(e) => { cursor = { i, j }; onEnter(e, i, j); }"
          @blur="hover = null"
          @keydown.enter.prevent="rowClick && r.clickable !== false && $emit('row', r.key)"
        ><span v-if="showValues && cell(i, j)?.text" class="truncate px-1" aria-hidden="true">{{ cell(i, j).text }}</span></div>
      </div>
    </div>

    <!-- hover card -->
    <div
      v-if="hover"
      class="overlay pointer-events-none absolute z-20 w-max max-w-[16rem] rounded-lg px-2.5 py-1.5 text-xs"
      :style="{ left: `${hover.x}px`, top: `${hover.y}px` }"
    >
      <p class="font-medium text-slate-900">{{ rows[hover.i].label }} · {{ cols[hover.j].title || cols[hover.j].label }}</p>
      <p class="text-slate-600">{{ describe(cell(hover.i, hover.j)) }}</p>
    </div>

    <!-- legend -->
    <div v-if="legend" class="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-2xs text-slate-500">
      <template v-if="scale === 'status'">
        <span v-for="s in ['good', 'warning', 'critical']" :key="s" class="flex items-center gap-1.5">
          <span class="size-2.5 rounded-sm" :style="{ background: STATUS_BG[s] }"></span>{{ STATUS_WORD[s] }}
        </span>
        <span class="flex items-center gap-1.5"><span class="size-2.5 rounded-sm" :style="{ background: NONE }"></span>no data</span>
      </template>
      <template v-else>
        <span class="tabular-nums">{{ legendLow }}</span>
        <span class="h-2 w-32 rounded-full" :style="{ background: legendGradient }"></span>
        <span class="tabular-nums">{{ legendHigh }}</span>
        <span v-if="legend !== true">{{ legend }}</span>
      </template>
    </div>
    </template>
  </div>
</template>

<script setup>
import { monotonePath, parsePolyline } from '../lib/smooth.js';
import { computed, ref } from 'vue';
import TabSwitch from './TabSwitch.vue';
import { usePref } from '../lib/prefs.js';
import { seriesColors } from '../lib/apex.js';

const props = defineProps({
  label: { type: String, default: 'heatmap' },
  // [{ key, label, sub? }]
  rows: { type: Array, default: () => [] },
  // [{ key, label, title? }]
  cols: { type: Array, default: () => [] },
  // values[row][col] = { v: number|null, text?, status?, note?, t?, hue? } or null;
  // t (0-1) places the cell on its own column's scale, for mixed units;
  // bg and ink set a cell's colours outright (categories such as stages).
  values: { type: Array, default: () => [] },
  scale: { type: String, default: 'sequential' },
  // Theme family for the sequential hue.
  hue: { type: String, default: 'indigo' },
  // [min, max] for sequential; the largest |v| for diverging (auto if null).
  domain: { type: Array, default: null },
  format: { type: Function, default: (v) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString('en') : (+v.toFixed(1)).toString()) },
  showValues: { type: Boolean, default: false },
  cellHeight: { type: String, default: '22px' },
  labelWidth: { type: String, default: '7.5rem' },
  // Show every nth column head (time axes); 1 = all.
  headEvery: { type: Number, default: 1 },
  headAlign: { type: String, default: 'text-center' },
  // true, or a caption shown beside the scale.
  legend: { type: [Boolean, String], default: true },
  rowClick: { type: Boolean, default: true },
  // A plainer chart to switch to: 'lines' (rows over time), 'bars' (an
  // additive breakdown per row), 'list' (status cells: what is not OK).
  alt: { type: String, default: null },
  // Bars: the columns that add up (by key); the rest are left out.
  barCols: { type: Array, default: null },
  // Lines: is a rise good (true), bad (false), or neither (null)?
  upGood: { type: Boolean, default: null },
  // Where the chosen view is remembered; the label by default.
  prefKey: { type: String, default: '' },
  // The view shown until someone picks one: a status grid that is mostly OK
  // reads better as the list of what is not.
  initialMode: { type: String, default: 'heatmap' },
});

const ALT_LABEL = { lines: 'Lines', bars: 'Bars', list: 'List' };
const mode = usePref(`chartAs.${props.prefKey || props.label}`, props.initialMode);
defineEmits(['row']);

const NONE = 'rgb(var(--c-slate-100))';
const STATUS_BG = {
  // OK recedes to a neutral tint so Watch and Act stand out; Watch is a tint
  // with dark ink, Act a solid fill.
  good: 'rgb(var(--c-slate-500) / 0.08)',
  warning: 'rgb(var(--c-amber-500) / 0.3)',
  critical: 'rgb(var(--c-rose-500) / 0.9)',
  neutral: 'rgb(var(--c-indigo-500) / 0.3)',
};
const STATUS_WORD = { good: 'OK', warning: 'Watch', critical: 'Act' };

const cell = (i, j) => props.values[i]?.[j] ?? null;
// Every nth head on a time axis, never one that would run past the right edge.
const showHead = (j) => props.headEvery <= 1 || (j % props.headEvery === 0 && j + props.headEvery <= props.cols.length);

const finite = computed(() => props.values.flat().map((c) => c?.v).filter((v) => Number.isFinite(v)));
const range = computed(() => {
  if (props.domain) return props.domain;
  const v = finite.value;
  if (!v.length) return [0, 1];
  if (props.scale === 'diverging') { const m = Math.max(...v.map(Math.abs)) || 1; return [-m, m]; }
  return [Math.min(0, ...v), Math.max(...v) || 1];
});

// Alpha steps of one hue over the surface: light to strong, in both themes.
const ALPHA_MIN = 0.08;
// Magnitude is the accent whatever the metric; only diverging brings a second
// hue (red, for below zero).
const seqHue = (family) => (family === 'rose' ? 'rose' : 'indigo');
function seq(t, family) {
  const a = ALPHA_MIN + Math.max(0, Math.min(1, t)) * (1 - ALPHA_MIN);
  return `rgb(var(--c-${seqHue(family)}-500) / ${a.toFixed(3)})`;
}
// Room names are IDs: set in mono like every other ID.
const isRoom = (label) => /^[WE]\d+[NS]\d+$/.test(String(label || ''));
function color(c) {
  if (c && c.bg) return c.bg;
  if (!c || (c.v === null && !c.status)) return NONE;
  if (props.scale === 'status') return STATUS_BG[c.status] || NONE;
  // A cell may bring its own place on its column's scale (t, 0-1) and hue.
  if (Number.isFinite(c.t)) return c.t <= 0 ? NONE : seq(c.t, c.hue || props.hue);
  if (!Number.isFinite(c.v)) return NONE;
  const [lo, hi] = range.value;
  if (props.scale === 'diverging') {
    if (Math.abs(c.v) < 1e-9) return NONE;
    const m = Math.max(Math.abs(lo), Math.abs(hi)) || 1;
    return seq(Math.abs(c.v) / m, c.v < 0 ? 'rose' : 'indigo');
  }
  return seq((c.v - lo) / ((hi - lo) || 1), props.hue);
}
// Ink that stays readable on the cell: light text on strong fills.
function cellText(c) {
  if (c && c.ink) return c.ink;
  if (props.scale === 'status') return c?.status === 'critical' ? 'text-snow' : c?.status === 'warning' ? 'text-amber-800' : 'text-slate-700';
  if (c && Number.isFinite(c.t)) return c.t > 0.55 ? 'text-snow' : c.t > 0 ? 'text-slate-800' : 'text-slate-400';
  if (!c || !Number.isFinite(c.v)) return 'text-slate-400';
  const [lo, hi] = range.value;
  const t = props.scale === 'diverging' ? Math.abs(c.v) / (Math.max(Math.abs(lo), Math.abs(hi)) || 1) : (c.v - lo) / ((hi - lo) || 1);
  return t > 0.55 ? 'text-snow' : 'text-slate-800';
}
function describe(c) {
  if (!c || (c.v === null && !c.status)) return 'no data';
  const parts = [];
  if (c.text) parts.push(c.text);
  else if (Number.isFinite(c.v)) parts.push(props.format(c.v));
  if (c.status && STATUS_WORD[c.status]) parts.push(STATUS_WORD[c.status]);
  if (c.note) parts.push(c.note);
  return parts.join(' · ');
}

const legendLow = computed(() => props.format(range.value[0]));
const legendHigh = computed(() => props.format(range.value[1]));
const legendGradient = computed(() => (props.scale === 'diverging'
  ? `linear-gradient(90deg, ${seq(1, 'rose')}, ${NONE}, ${seq(1, 'indigo')})`
  : `linear-gradient(90deg, ${seq(0, props.hue)}, ${seq(1, props.hue)})`));

const hover = ref(null);
// ── Lines ──────────────────────────────────────────────────────────────────
const linesGrid = computed(() => `${props.labelWidth} 1fr 4.5rem 4.5rem`);
const rowValues = (i) => props.cols.map((_, j) => cell(i, j)?.v).map((v) => (Number.isFinite(v) ? v : null));
// Each row on its own scale, so its shape shows (on one shared scale a 3K
// swing in a 50K bank was a flat line); never narrower than a tenth of the
// whole range, so a quiet row stays quiet. Now and Change carry the numbers.
const globalSpan = computed(() => {
  const v = finite.value;
  return v.length ? (Math.max(...v) - Math.min(...v)) || 1 : 1;
});
function rowRange(i) {
  const v = rowValues(i).filter((x) => x !== null);
  if (!v.length) return [0, 1];
  if (props.scale === 'diverging') {
    const m = Math.max(globalSpan.value * 0.05, ...v.map(Math.abs));
    return [-m, m];
  }
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  const span = Math.max(hi - lo, globalSpan.value * 0.1);
  const mid = (lo + hi) / 2;
  return [mid - span / 2, mid + span / 2];
}
const yOf = (v, [lo, hi]) => 26 - ((v - lo) / (hi - lo)) * 24;
// The zero line of a row that crosses zero (bank change).
const lineZero = computed(() => (props.scale === 'diverging' ? 14 : null));
function linePoints(i) {
  const v = rowValues(i);
  const n = v.length;
  const range = rowRange(i);
  const pts = v.map((x, j) => (x === null ? null : `${n > 1 ? ((j / (n - 1)) * 100).toFixed(1) : 50},${yOf(x, range).toFixed(1)}`)).filter(Boolean);
  return pts.length > 1 ? pts.join(' ') : null;
}
const lastOf = (i) => rowValues(i).filter((x) => x !== null).at(-1);
const firstOf = (i) => rowValues(i).find((x) => x !== null);
const lineNow = (i) => (lastOf(i) === undefined ? '—' : props.format(lastOf(i)));
function changeOf(i) {
  const v = rowValues(i).filter((x) => x !== null);
  if (v.length < 2) return null;
  return props.scale === 'diverging' ? v.reduce((s, x) => s + x, 0) : v.at(-1) - v[0];
}
function lineChange(i) {
  const d = changeOf(i);
  if (d === null) return '—';
  return `${d > 0 ? '+' : d < 0 ? '−' : '±'}${props.format(Math.abs(d))}`;
}
function changeClass(i) {
  const d = changeOf(i);
  if (!d || props.upGood === null) return 'text-slate-500';
  return (d > 0) === props.upGood ? 'text-emerald-600' : 'text-rose-600';
}
const lineSummary = (i) => `now ${lineNow(i)}, ${props.scale === 'diverging' ? 'net' : 'change'} ${lineChange(i)}${firstOf(i) !== undefined ? `, from ${props.format(firstOf(i))}` : ''}`;

// ── Bars ───────────────────────────────────────────────────────────────────
// Fixed colour per column, in order; past eight they fold into "Other".
const MAX_GROUPS = 8;
const barColIdx = computed(() => props.cols.map((c, j) => ({ c, j })).filter(({ c }) => !props.barCols || props.barCols.includes(c.key)));
const barGroups = computed(() => {
  const cols = barColIdx.value;
  const keep = cols.length > MAX_GROUPS ? cols.slice(0, MAX_GROUPS - 1) : cols;
  const groups = keep.map(({ c, j }, k) => ({ key: c.key, label: c.title || c.label, js: [j], color: seriesColors()[k % seriesColors().length] }));
  if (cols.length > MAX_GROUPS) groups.push({ key: '_other', label: `Other (${cols.slice(MAX_GROUPS - 1).map(({ c }) => c.label).join(', ')})`, js: cols.slice(MAX_GROUPS - 1).map(({ j }) => j), color: seriesColors().at(-1) });
  return groups;
});
function barSegs(i) {
  return barGroups.value.map((g) => ({ key: g.key, color: g.color, label: g.label, v: g.js.reduce((s, j) => s + Math.max(0, Number(cell(i, j)?.v) || 0), 0) })).filter((x) => x.v > 0);
}
const barTotal = (i) => barSegs(i).reduce((s, x) => s + x.v, 0);
const barMax = computed(() => Math.max(1e-9, ...props.rows.map((_, i) => barTotal(i))));
const barTitle = (i) => `${props.rows[i].label}: ${barSegs(i).map((x) => `${x.label} ${props.format(x.v)}`).join(', ') || 'nothing'}`;

// ── List ───────────────────────────────────────────────────────────────────
const listRows = computed(() => {
  const flagged = [];
  const fine = [];
  props.rows.forEach((r, i) => {
    const cells = props.cols.map((c, j) => ({ col: c.label, ...(cell(i, j) || {}) }))
      .filter((c) => c.status === 'warning' || c.status === 'critical')
      .filter((c) => c.col.toLowerCase() !== 'health')
      .sort((a, b) => (a.status === 'critical' ? -1 : 0) - (b.status === 'critical' ? -1 : 0));
    if (cells.length) flagged.push({ row: r, cells });
    else fine.push(r);
  });
  flagged.sort((a, b) => b.cells.filter((c) => c.status === 'critical').length - a.cells.filter((c) => c.status === 'critical').length || b.cells.length - a.cells.length);
  return { flagged, fine };
});

const rootEl = ref(null);
const gridEl = ref(null);
// The grid's one tab stop, and arrow-key movement between cells.
const cursor = ref({ i: 0, j: 0 });
function onGridKey(e) {
  const at = e.target?.dataset?.cell;
  if (!at) return;
  const [i, j] = at.split(':').map(Number);
  const last = { i: props.rows.length - 1, j: props.cols.length - 1 };
  const next = {
    ArrowRight: { i, j: Math.min(last.j, j + 1) }, ArrowLeft: { i, j: Math.max(0, j - 1) },
    ArrowDown: { i: Math.min(last.i, i + 1), j }, ArrowUp: { i: Math.max(0, i - 1), j },
    Home: { i, j: 0 }, End: { i, j: last.j },
  }[e.key];
  if (!next) return;
  e.preventDefault();
  cursor.value = next;
  gridEl.value?.querySelector(`[data-cell="${next.i}:${next.j}"]`)?.focus();
}
function onEnter(e, i, j) {
  const r = e.currentTarget.getBoundingClientRect();
  const root = rootEl.value.getBoundingClientRect();
  // Below the cell; held inside the grid near the right edge.
  const x = Math.min(r.left - root.left, root.width - 220);
  hover.value = { i, j, x: Math.max(0, x), y: r.bottom - root.top + 4 };
}
</script>
