<template>
  <!-- CPU by role or by phase over the range: which one made a spike, and
       whether it is a moment or a habit. One scale for every row (CPU a tick),
       so the rows compare. -->
  <Panel title="Where CPU went, over time" :icon="faFire" :subtitle="by === 'role' ? 'CPU a tick by creep role' : 'CPU a tick by main-loop phase'">
    <template #actions>
      <TabSwitch v-model="by" :tabs="[{ key: 'role', label: 'By role' }, { key: 'phase', label: 'By phase' }]" />
    </template>
    <p v-if="!cols.length" class="py-8 text-center text-sm text-slate-400">Not enough history in this range yet.</p>
    <div v-else class="-mx-1 overflow-x-auto px-1">
      <div class="min-w-[560px]">
        <Heatmap
          :label="`CPU by ${by} over time`" hue="amber" :rows="rows" :cols="cols" :values="values" :head-every="headEvery"
          cell-height="18px" label-width="7.5rem" head-align="text-left" :row-click="false"
          :format="(v) => (+v).toFixed(2)" legend="CPU a tick"
          alt="lines" pref-key="cpuHeatmap" :up-good="false"
        />
      </div>
    </div>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faFire } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import Heatmap from './Heatmap.vue';
import TabSwitch from './TabSwitch.vue';
import { fmtTime, fmtDateTime } from '../lib/format.js';
import { usePref } from '../lib/prefs.js';

const props = defineProps({ history: { type: Array, default: () => [] } });

const by = usePref('cpuHeatmap', 'role');
// At most this many columns: a cell narrower than a few pixels is noise.
const MAX_COLS = 60;

const source = (r) => (by.value === 'role'
  ? Object.fromEntries(Object.entries(r.roles_cpu || {}).map(([k, v]) => [k, Number(v?.cpu) || 0]))
  : Object.fromEntries(Object.entries(r.phases || {}).filter(([k]) => k !== 'total').map(([k, v]) => [k, Number(v) || 0])));

const rowsWithData = computed(() => props.history.filter((r) => Object.keys(source(r)).length));

// Groups of consecutive points, averaged: one column each.
const groups = computed(() => {
  const pts = rowsWithData.value;
  const size = Math.max(1, Math.ceil(pts.length / MAX_COLS));
  const out = [];
  for (let i = 0; i < pts.length; i += size) out.push(pts.slice(i, i + size));
  return out;
});

const cols = computed(() => {
  const g = groups.value;
  const span = g.length > 1 ? Number(g.at(-1)[0].ts) - Number(g[0][0].ts) : 0;
  const label = span > 36 * 3_600_000 ? fmtDateTime : fmtTime;
  return g.map((grp) => ({ key: Number(grp[0].ts), label: label(Number(grp[0].ts)), title: fmtDateTime(Number(grp[0].ts)) }));
});
const headEvery = computed(() => Math.max(1, Math.ceil(cols.value.length / 6)));

const averaged = computed(() => groups.value.map((grp) => {
  const sum = {};
  for (const r of grp) for (const [k, v] of Object.entries(source(r))) sum[k] = (sum[k] || 0) + v;
  for (const k in sum) sum[k] /= grp.length;
  return sum;
}));

// Biggest total first; parts that never reach 0.05 a tick left out.
const rows = computed(() => {
  const total = {};
  for (const col of averaged.value) for (const [k, v] of Object.entries(col)) total[k] = (total[k] || 0) + v;
  const n = Math.max(1, averaged.value.length);
  return Object.entries(total)
    .filter(([, t]) => t / n >= 0.05)
    .sort((a, b) => b[1] - a[1])
    .map(([k, t]) => ({ key: k, label: k, sub: (t / n).toFixed(2) }));
});

const values = computed(() => rows.value.map((r) => averaged.value.map((col) => (col[r.key] === undefined ? null : { v: col[r.key] }))));
</script>
