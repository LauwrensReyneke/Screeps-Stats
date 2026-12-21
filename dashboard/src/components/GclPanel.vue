<template>
  <Panel title="GCL push" :subtitle="subtitle">
    <template #info>
      GCL grows by controller progress, and the goal is to bring <b>next level</b> down.
      Progress is energy times boost: an upgrader boosted with XGH2O makes two
      progress per energy (GH2O 1.8, GH 1.5). RCL8 controllers take at most 15
      a tick, so the uncapped RCL7 rooms are where boosts and surplus energy pay.
      A healthy room above its reserve (30K at RCL8, 50K below) goes into
      <b>GCL focus</b> and spends the excess on its controller.
    </template>


    <div class="grid grid-cols-1 gap-5 xl:grid-cols-5">
      <div class="xl:col-span-2">
        <div class="flex items-baseline justify-between">
          <h3 class="text-sm font-medium text-slate-900">Time to next level</h3>
          <span class="text-xs text-slate-500">lower is better</span>
        </div>
        <ApexChart v-if="trend.eta.length > 1" type="line" height="250" :options="etaOptions" :series="etaSeries" />
        <EmptyChart v-else :height="250">Needs a few more points in this range.</EmptyChart>
      </div>
      <div class="xl:col-span-3">
        <div class="flex items-baseline justify-between">
          <h3 class="text-sm font-medium text-slate-900" title="Energy a tick into each controller, averaged over the range (stopped stretches count). Boosts turn the same energy into more progress.">Upgrade energy per room</h3>
          <div class="flex items-center gap-3 text-xs text-slate-500">
            <span class="inline-flex items-center gap-1"><span class="size-2 rounded-full" :style="{ background: PALETTE.indigo }"></span>GCL focus</span>
            <span class="inline-flex items-center gap-1"><span class="size-2 rounded-full" :style="{ background: boostedColor() }"></span>boosted</span>
            <span class="inline-flex items-center gap-1"><span class="size-2 rounded-full" :style="{ background: BAR_PLAIN }"></span>other</span>
          </div>
        </div>
        <ApexChart v-if="reported" type="bar" :height="Math.max(230, bars.length * 24 + 40)" :options="barOptions" :series="barSeries" />
        <EmptyChart v-else :height="230">Upgrade rates appear once the bot reports them.</EmptyChart>
      </div>
    </div>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import ApexChart from '../lib/charts.js';
import Panel from './Panel.vue';
import EmptyChart from './EmptyChart.vue';
import { base, chrome, PALETTE, stableOptions } from '../lib/apex.js';
import { fmtCompact } from '../lib/format.js';
import { etaTrend, RCL8_CAP } from '../lib/derive.js';
import { isDark } from '../lib/theme.js';

const props = defineProps({
  history: { type: Array, default: () => [] },
  roomSeries: { type: Object, default: () => ({}) },
  rooms: { type: Array, default: () => [] },
  // The bot's reason for the last boost purchase (or its absence).
  boostStatus: { type: String, default: null },
  // Boost chemistry: { hub, step, target, stock } (bot lib.chem).
  chem: { type: Object, default: null },
  // Boosted rooms receiving RCL8 surplus: [{ room, gain }] (bot lib.terminals).
  gclExport: { type: Array, default: () => [] },
});

// GCL focus is the accent; boosted a lighter step of it; the rest neutral.
// Read when the chart is built, so a theme switch takes the dark steps.
const BAR_PLAIN = PALETTE.muted;
const BAR_BOOSTED_LIGHT = '#93c5fd';
const BAR_BOOSTED_DARK = '#1e4f8a';
const boostedColor = () => (isDark.value ? BAR_BOOSTED_DARK : BAR_BOOSTED_LIGHT);
const KEYS = { progress: 'gcl_progress', total: 'gcl_progress_total', level: 'gcl_level' };

const gclRows = computed(() => props.history.filter((r) => r.gcl_progress_total > 0));
const trend = computed(() => etaTrend(gclRows.value, KEYS));


const owned = computed(() => props.rooms.filter((r) => r.owned));

// Upgrade energy a tick per room, averaged over every point in the range:
// a stretch with no upgrading counts as 0 (leaving it out made a room that
// kept stopping look as strong as one that never did). The frame's value
// where there is no history yet.
const bars = computed(() => owned.value
  .map((r) => {
    const s = (props.roomSeries[r.name] || []).filter((p) => Number.isFinite(Number(p.upgrade_per_tick)));
    const avg = s.length ? s.reduce((a, p) => a + Number(p.upgrade_per_tick), 0) / s.length : (r.upgradePerTick || 0);
    return {
      name: r.name, rcl: r.rcl, focus: !!r.gclFocus, boosted: r.boostedWork > 0,
      boostShare: r.upgradeWork ? r.boostedWork / r.upgradeWork : 0,
      value: +avg.toFixed(1),
    };
  })
  .sort((a, b) => b.value - a.value));

// The bot reports upgrade energy from the version that measures it onward;
// before that every room reads 0, which is no data rather than no upgrading.
const reported = computed(() => bars.value.some((b) => b.value > 0));

const totalUpgrade = computed(() => owned.value.reduce((s, r) => s + (r.upgradePerTick || 0), 0));
const focused = computed(() => owned.value.filter((r) => r.gclFocus));
const boostedWork = computed(() => owned.value.reduce((s, r) => s + (r.boostedWork || 0), 0));
const boostStock = computed(() => owned.value.reduce((s, r) => s + (r.boostStock || 0), 0));
const boostReported = computed(() => owned.value.some((r) => r.upgradeWork > 0 || r.boostLab));


const subtitle = computed(() => {
  const n = focused.value.length;
  const focus = n ? `${n} room${n === 1 ? '' : 's'} in GCL focus` : 'No room above its reserve';
  // The headline tiles above carry next level, rate, boosted share and stock;
  // this line adds what they do not: where the energy goes and why no boosts.
  const parts = [focus];
  if (reported.value) parts.push(`${totalUpgrade.value.toFixed(0)} energy a tick into controllers`);
  if (boostReported.value && boostStock.value === 0 && boostedWork.value === 0 && props.boostStatus) parts.push(`not buying boosts: ${props.boostStatus}`);
  // RCL8 rooms keep small upgraders and ship their surplus here instead.
  if (props.gclExport.length) {
    parts.push(`RCL8 surplus → ${props.gclExport.map((e) => `${e.room} (×${e.gain.toFixed(2)})`).join(', ')}`);
  }
  return parts.join(' · ');
});

// ── Time to next level ─────────────────────────────────────────────────────
const etaSeries = computed(() => [{ name: 'Days to next level', data: trend.value.eta }]);
const etaOptions = stableOptions(() => base({
  // An ETA is a level, not a quantity: a line, no fill under it.
  colors: [PALETTE.indigo],
  stroke: { width: 2 },
  legend: { show: false },
  yaxis: [{ labels: { formatter: (v) => `${v.toFixed(v < 10 ? 1 : 0)}d` } }],
  tooltip: {
    y: {
      formatter: (v, { dataPointIndex }) => {
        const ph = trend.value.perHour[dataPointIndex];
        return `${v.toFixed(1)} days${ph ? ` · ${fmtCompact(ph[1])}/hour` : ''}`;
      },
    },
  },
}));

// ── Per room ───────────────────────────────────────────────────────────────
const barSeries = computed(() => [{ name: 'Upgrade energy / tick', data: bars.value.map((b) => b.value) }]);
const barOptions = stableOptions(() => base({
  chart: { type: 'bar' },
  plotOptions: { bar: { horizontal: true, borderRadius: 4, borderRadiusApplication: 'end', barHeight: '64%', distributed: true, dataLabels: { position: 'top' } } },
  colors: bars.value.map((b) => (b.focus ? PALETTE.indigo : b.boosted ? boostedColor() : BAR_PLAIN)),
  legend: { show: false },
  dataLabels: {
    enabled: true,
    offsetX: 22,
    formatter: (v) => v.toFixed(1),
    style: { fontSize: '11px', fontWeight: 500, colors: [chrome().ink] },
  },
  xaxis: { type: 'category', categories: bars.value.map((b) => `${b.name} · ${b.rcl}`), labels: { formatter: (v) => Math.round(v) } },
  yaxis: [{ labels: { style: { fontSize: '11px', fontWeight: 600 } } }],
  annotations: {
    xaxis: [{
      x: RCL8_CAP, borderColor: PALETTE.slate, strokeDashArray: 4,
      label: {
        text: `RCL8 cap ${RCL8_CAP} (RCL8 rooms only)`, orientation: 'horizontal', position: 'top', offsetY: -8,
        borderColor: 'transparent', style: { color: PALETTE.slate, background: 'transparent', fontWeight: 500, fontSize: '11px' },
      },
    }],
  },
  grid: { yaxis: { lines: { show: false } }, padding: { top: 16, right: 30 } },
  tooltip: {
    y: {
      formatter: (v, { dataPointIndex }) => {
        const b = bars.value[dataPointIndex];
        if (!b) return `${v.toFixed(1)} energy/tick`;
        const tags = [b.focus && 'GCL focus', b.boosted && `${Math.round(b.boostShare * 100)}% boosted`].filter(Boolean);
        return `${v.toFixed(1)} energy/tick, range average${tags.length ? ` · ${tags.join(' · ')}` : ''}`;
      },
    },
  },
}));
</script>
