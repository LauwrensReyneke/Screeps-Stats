<template>
  <!-- Every room over the range, one row each: a moment or a trend, and
       which rooms move together. -->
  <Panel title="Rooms over time" :icon="faChartGantt" :subtitle="metric.blurb">
    <template #actions>
      <TabSwitch v-model="metricKey" :tabs="METRICS.map((m) => ({ key: m.key, label: m.label }))" />
    </template>
    <p v-if="!cols.length" class="py-8 text-center text-sm text-slate-400">Not enough history in this range yet.</p>
    <div v-else class="-mx-1 overflow-x-auto px-1">
      <div class="min-w-[560px]">
        <Heatmap
          :label="`Rooms over time: ${metric.label}`" :scale="metric.scale" :hue="metric.hue" :domain="metric.domain || null"
          :format="metric.format" :rows="rowsOut" :cols="cols" :values="values" :head-every="headEvery"
          cell-height="18px" label-width="6.5rem" head-align="text-left" :legend="metric.legend"
          alt="lines" pref-key="roomTimeline" :up-good="metric.upGood"
          @row="$emit('open', $event)"
        />
      </div>
    </div>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faChartGantt } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import Heatmap from './Heatmap.vue';
import TabSwitch from './TabSwitch.vue';
import { fmtCompact, fmtSigned, fmtTime, fmtDateTime } from '../lib/format.js';
import { usePref } from '../lib/prefs.js';

const props = defineProps({
  rooms: { type: Array, default: () => [] },
  roomSeries: { type: Object, default: () => ({}) },
});
defineEmits(['open']);

const stored = (p) => (Number(p.storage_energy) || 0) + (Number(p.terminal_energy) || 0);
const METRICS = [
  {
    key: 'stored', label: 'Bank', hue: 'indigo', scale: 'sequential', legend: 'storage + terminal', upGood: true,
    blurb: 'storage and terminal energy in each room over the range; select a room for its detail',
    value: (p) => stored(p), format: (v) => fmtCompact(v),
  },
  {
    key: 'change', label: 'Bank change', hue: 'emerald', scale: 'diverging', legend: 'per point: falling (rose) to rising (emerald)', upGood: true,
    blurb: 'how much each room banked or drew down from one point to the next',
    value: (p, prev) => (prev ? stored(p) - stored(prev) : null), format: (v) => fmtSigned(v),
  },
  {
    key: 'upgrade', label: 'Upgrade', hue: 'violet', scale: 'sequential', domain: [0, 15], legend: 'energy a tick, RCL8 cap 15', upGood: true,
    blurb: 'energy a tick each room put into its controller',
    value: (p) => Number(p.upgrade_per_tick) || 0, format: (v) => `${(+v).toFixed(1)}/t`,
  },
  {
    key: 'spawn', label: 'Spawn fill', hue: 'emerald', scale: 'sequential', domain: [0, 1], legend: 'spawn energy filled', upGood: true,
    blurb: 'how full each room kept its spawns and extensions: pale is a room that cannot spawn',
    value: (p) => (p.energy_cap ? Math.min(1, p.energy / p.energy_cap) : null), format: (v) => `${Math.round(v * 100)}%`,
  },
  {
    key: 'busy', label: 'Spawns busy', hue: 'amber', scale: 'sequential', domain: [0, 1], legend: 'share of spawn time spawning', upGood: null,
    blurb: 'how busy each room kept its spawns: dark is a room that cannot spawn any faster',
    value: (p) => (p.spawn_busy === null || p.spawn_busy === undefined ? null : Number(p.spawn_busy)), format: (v) => `${Math.round(v * 100)}%`,
  },
  {
    key: 'uptime', label: 'Upgrader time', hue: 'violet', scale: 'sequential', domain: [0, 1], legend: 'share of upgrader time upgrading', upGood: true,
    blurb: 'how much of its upgraders\' time each room spent upgrading: pale is waiting, fetching or walking',
    value: (p) => {
      const m = p.upgraders;
      if (!m) return null;
      const all = Object.values(m).reduce((s, v) => s + (Number(v) || 0), 0);
      return all > 0 ? (Number(m.upgrade) || 0) / all : 0;
    },
    format: (v) => `${Math.round(v * 100)}%`,
  },
  {
    key: 'cpu', label: 'CPU', hue: 'amber', scale: 'sequential', legend: 'room CPU a tick', upGood: false,
    blurb: 'CPU each room cost, by its creeps and structures',
    value: (p) => Number(p.room_cpu) || 0, format: (v) => (+v).toFixed(2),
  },
];
const metricKey = usePref('roomTimeline', 'stored');
const metric = computed(() => METRICS.find((m) => m.key === metricKey.value) || METRICS[0]);

const names = computed(() => props.rooms.filter((r) => r.owned).map((r) => r.name).sort());
const rowsOut = computed(() => names.value.map((n) => ({ key: n, label: n })));

// Columns: the time buckets any room has, in order (the API buckets every
// room on the same boundaries).
const cols = computed(() => {
  const seen = new Map();
  for (const n of names.value) {
    for (const p of props.roomSeries[n] || []) {
      const k = Number(p.bucket ?? p.ts);
      if (!seen.has(k)) seen.set(k, Number(p.ts));
    }
  }
  const keys = [...seen.keys()].sort((a, b) => a - b);
  const span = keys.length > 1 ? keys.at(-1) - keys[0] : 0;
  const label = span > 36 * 3_600_000 ? fmtDateTime : fmtTime;
  return keys.map((k) => ({ key: k, label: label(seen.get(k)), title: fmtDateTime(seen.get(k)) }));
});
const headEvery = computed(() => Math.max(1, Math.ceil(cols.value.length / 6)));

const values = computed(() => names.value.map((n) => {
  const byBucket = new Map();
  for (const p of props.roomSeries[n] || []) byBucket.set(Number(p.bucket ?? p.ts), p);
  let prev = null;
  return cols.value.map((c) => {
    const p = byBucket.get(c.key);
    if (!p) return null;
    const v = metric.value.value(p, prev);
    prev = p;
    return { v: Number.isFinite(v) ? v : null };
  });
}));
</script>
