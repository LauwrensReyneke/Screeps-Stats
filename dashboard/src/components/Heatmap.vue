<template>
  <!-- A grid of rows × columns, each cell coloured by its value:
       sequential  one hue, light (low) to strong (high);
       diverging   rose below zero, emerald above, neutral at zero;
       status      good / warning / critical, with the value printed.
       Every cell carries its value as text (title, and printed when there is
       room), so the colour is never the only way to read it. -->
  <div ref="rootEl" class="relative" @mouseleave="hover = null">
    <div class="grid gap-[2px]" :style="{ gridTemplateColumns: `${labelWidth} repeat(${cols.length}, minmax(0, 1fr))` }" role="table" :aria-label="label">
      <!-- column heads -->
      <div role="columnheader"></div>
      <div
        v-for="(c, j) in cols" :key="`h${c.key}`" role="columnheader"
        class="whitespace-nowrap pb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400"
        :class="[headAlign, headEvery > 1 ? 'overflow-visible' : 'truncate']"
        :title="c.title || c.label"
      >{{ showHead(j) ? c.label : '' }}</div>

      <template v-for="(r, i) in rows" :key="r.key">
        <div role="rowheader" class="flex min-w-0 items-center pr-2" :style="{ height: cellHeight }">
          <button
            v-if="r.clickable !== false && rowClick" type="button"
            class="min-w-0 truncate text-left text-xs font-bold text-slate-800 hover:text-indigo-600 hover:underline"
            @click="$emit('row', r.key)"
          >{{ r.label }}<span v-if="r.sub" class="ml-1 text-[10px] font-semibold text-slate-400">{{ r.sub }}</span></button>
          <span v-else class="min-w-0 truncate text-xs font-bold text-slate-800">{{ r.label }}<span v-if="r.sub" class="ml-1 text-[10px] font-semibold text-slate-400">{{ r.sub }}</span></span>
        </div>
        <div
          v-for="(c, j) in cols" :key="`${r.key}-${c.key}`" role="cell"
          class="flex min-w-0 items-center justify-center overflow-hidden rounded-[3px] text-[11px] font-bold tabular-nums transition-[outline] duration-75"
          :class="[hover && hover.i === i && hover.j === j ? 'outline outline-2 outline-slate-500' : '', cellText(cell(i, j))]"
          :style="{ height: cellHeight, background: color(cell(i, j)) }"
          :title="`${r.label} · ${c.title || c.label}: ${describe(cell(i, j))}`"
          @mouseenter="(e) => onEnter(e, i, j)"
        ><span v-if="showValues && cell(i, j)?.text" class="truncate px-1">{{ cell(i, j).text }}</span></div>
      </template>
    </div>

    <!-- hover card -->
    <div
      v-if="hover"
      class="pointer-events-none absolute z-20 w-max max-w-[16rem] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs shadow-lg"
      :style="{ left: `${hover.x}px`, top: `${hover.y}px` }"
    >
      <p class="font-bold text-slate-900">{{ rows[hover.i].label }} · {{ cols[hover.j].title || cols[hover.j].label }}</p>
      <p class="text-slate-600">{{ describe(cell(hover.i, hover.j)) }}</p>
    </div>

    <!-- legend -->
    <div v-if="legend" class="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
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
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';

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
});
defineEmits(['row']);

const NONE = 'rgb(var(--c-slate-100))';
const STATUS_BG = {
  // OK recedes so Watch and Act stand out.
  good: 'rgb(var(--c-emerald-500) / 0.22)',
  warning: 'rgb(var(--c-amber-500) / 0.8)',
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
function seq(t, family) {
  const a = ALPHA_MIN + Math.max(0, Math.min(1, t)) * (1 - ALPHA_MIN);
  return `rgb(var(--c-${family}-500) / ${a.toFixed(3)})`;
}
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
    return seq(Math.abs(c.v) / m, c.v < 0 ? 'rose' : 'emerald');
  }
  return seq((c.v - lo) / ((hi - lo) || 1), props.hue);
}
// Ink that stays readable on the cell: light text on strong fills.
function cellText(c) {
  if (c && c.ink) return c.ink;
  if (props.scale === 'status') return c?.status === 'critical' || c?.status === 'warning' ? 'text-snow' : 'text-slate-800';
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
  ? `linear-gradient(90deg, ${seq(1, 'rose')}, ${NONE}, ${seq(1, 'emerald')})`
  : `linear-gradient(90deg, ${seq(0, props.hue)}, ${seq(1, props.hue)})`));

const hover = ref(null);
const rootEl = ref(null);
function onEnter(e, i, j) {
  const r = e.currentTarget.getBoundingClientRect();
  const root = rootEl.value.getBoundingClientRect();
  // Below the cell; held inside the grid near the right edge.
  const x = Math.min(r.left - root.left, root.width - 220);
  hover.value = { i, j, x: Math.max(0, x), y: r.bottom - root.top + 4 };
}
</script>
