<template>
  <!-- What the colony loses, in one unit: `energy` (in the Economy view) or
       `cpu` (in Systems). Waste was a view of its own and repeated both; each
       half now sits beside the figures it is lost from. -->
  <div class="flex flex-col gap-5">
    <!-- Not everything is measured until the bot reports it. -->
    <div v-if="!report.measured" class="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-600">
      <font-awesome-icon :icon="faCircleInfo" class="mt-0.5 text-slate-400" />
      <p v-if="part === 'energy'">
        Showing what the ledger already measures. <b>Energy left in the sources and decay</b> arrive once the bot's waste
        metrics (ECO-37) are deployed.
      </p>
      <p v-else>
        Showing what the CPU phases already measure. <b>Idle creeps, early deaths and CPU lost at a full bucket</b> arrive
        once the bot's waste metrics (ECO-37) are deployed.
      </p>
    </div>

    <!-- The verdict in a sentence, and its two ratios against what comes in. -->
    <p class="text-sm text-slate-600">
      <template v-if="part === 'energy'">
        Losing <b class="text-slate-900">{{ fmt(report.energy.lost) }} energy a tick</b><span v-if="report.energy.potential"> ({{ pctOf(report.energy.lost, report.energy.potential) }} of what {{ report.energy.capKnown ? 'the sources give' : 'comes in' }})</span><template v-if="perDay">, about {{ fmtCompact(report.energy.lost * perDay) }} a day</template>.
        <template v-if="topEnergy">Biggest leak: <b class="text-slate-900">{{ topEnergy.label.toLowerCase() }}</b> ({{ fmt(topEnergy.perTick) }}/t)<span v-if="topEnergy.rooms?.length">, most in {{ topEnergy.rooms.join(', ') }}</span>.</template>
      </template>
      <template v-else>
        Losing <b class="text-slate-900">{{ fmtFixed(report.cpu.lost) }} CPU a tick</b><span v-if="report.cpu.used"> ({{ pctOf(report.cpu.lost, report.cpu.used) }} of the CPU used)</span>, with {{ fmtFixed(report.cpu.overhead, 1) }} CPU of overhead.
      </template>
    </p>
    <div class="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-2">
      <VitalTile v-for="t in tiles" :key="t.label" v-bind="t" />
    </div>

    <!-- Energy: where the sources' energy goes (used, overhead, lost). -->
    <section v-if="part === 'energy' && flow.length" class="card">
      <header class="flex flex-wrap items-baseline gap-x-3 border-b border-slate-200 px-5 py-3">
        <h3 class="text-base font-medium text-slate-900">Used, overhead and lost</h3>
        <span class="text-xs text-slate-500">{{ fmt(flowTotal) }} a tick{{ report.energy.capKnown ? ', if every source were harvested' : ' coming in' }}</span>
      </header>
      <div class="px-5 pb-4 pt-4">
        <div class="flex h-6 w-full gap-[2px] overflow-hidden rounded-md">
          <div
            v-for="s in flow" :key="s.key"
            class="flex items-center justify-center overflow-hidden text-2xs font-medium"
            :class="[s.cls, /-(100|200|300)$/.test(s.cls) ? 'text-slate-800' : 'text-snow']"
            :style="{ width: `${(s.value / flowTotal) * 100}%` }"
            :title="`${s.label}: ${fmt(s.value)}/t (${pctOf(s.value, flowTotal)})`"
          ><span v-if="s.value / flowTotal > 0.07" class="truncate px-1">{{ s.label }}</span></div>
        </div>
        <ul class="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          <li v-for="s in flow" :key="s.key" class="flex items-center gap-1.5">
            <span class="size-2.5 rounded-sm" :class="s.cls"></span>
            <span class="text-slate-700">{{ s.label }}</span>
            <span class="text-slate-500">{{ fmt(s.value) }} · {{ pctOf(s.value, flowTotal) }}</span>
          </li>
        </ul>
      </div>
    </section>

    <section class="grid grid-cols-1 items-start gap-5" :class="hasChart ? 'xl:grid-cols-2' : ''">
      <LeakList
        v-if="part === 'energy'"
        title="Energy leaks" unit="/t" :base="report.energy.potential || 0"
        :subtitle="report.energy.capKnown ? 'a tick, and as a share of what the sources give' : 'a tick, and as a share of what comes in'"
        :items="report.energy.items" @open-room="$emit('open-room', $event)"
      />
      <LeakList
        v-else
        title="CPU leaks" unit="/t" :base="report.cpu.used" :digits="2"
        subtitle="a tick, and as a share of the CPU used"
        :items="report.cpu.items"
      />
      <!-- Over the range: are the leaks shrinking? -->
      <Panel v-if="part === 'energy' && series.energy.length" title="Energy lost over time" subtitle="a tick, stacked by cause">
        <ApexChart :key="`we-${rangeKey}`" type="area" height="240" :options="energyChart" :series="series.energy" />
      </Panel>
      <Panel v-if="part === 'cpu' && series.cpu.length" title="CPU lost over time" subtitle="a tick">
        <ApexChart :key="`wc-${rangeKey}`" type="line" height="240" :options="cpuChart" :series="series.cpu" />
      </Panel>
    </section>

    <Panel v-if="part === 'energy'" title="Energy lost by room" subtitle="a tick, by cause; darker is more; select a room for its detail">
      <div class="-mx-1 overflow-x-auto px-1">
        <div class="min-w-[520px]">
          <Heatmap
            label="Energy lost by room and cause" :rows="roomRows" :cols="ROOM_COLS" :values="roomCells" hue="rose"
            show-values cell-height="28px" label-width="6.5rem" :legend="false" @row="$emit('open-room', $event)"
            alt="bars" pref-key="wasteRooms" :bar-cols="['unharvested', 'other', 'linkLoss', 'decay']" :format="(v) => (+v).toFixed(1)"
          />
        </div>
      </div>
      <p class="mt-2.5 text-2xs text-slate-500">
        Loss columns share one scale (up to {{ fmt(lossMax) }}/t); <b>Lost</b> has its own; <b>Harvested</b> is darker the less
        of the sources' energy was taken.
      </p>
    </Panel>

    <Panel v-if="part === 'cpu'" title="Idle creeps" subtitle="runs a tick that neither moved nor acted, by role">
      <p v-if="!report.idle.length" class="py-6 text-center text-sm text-slate-400">Measured once the bot's ECO-37 change is deployed.</p>
      <ul v-else class="flex flex-col gap-2.5">
        <li v-for="r in idleShown" :key="r.role">
          <div class="flex items-baseline gap-2 text-sm">
            <span class="font-medium text-slate-900">{{ r.role }}</span>
            <span class="text-xs text-slate-400">{{ fmtFixed(r.creeps, 1) }} on average</span>
            <span class="ml-auto font-medium text-slate-900">{{ fmtPct(r.share) }}</span>
            <span class="w-16 text-right text-xs text-slate-500">{{ fmtFixed(r.cpu) }} CPU</span>
          </div>
          <Meter class="mt-1" :value="r.share" :max="1" :status="r.share >= 0.4 ? 'critical' : r.share >= 0.2 ? 'warning' : 'good'" thin :label="`${r.role} idle`" />
        </li>
        <li v-if="neverIdle.length" class="text-xs text-slate-500">Never idle: {{ neverIdle.join(', ') }}</li>
      </ul>
      <p v-if="report.early && report.early.creeps" class="mt-4 border-t border-slate-200 pt-3 text-xs text-slate-500">
        <b class="text-slate-700">{{ report.early.creeps }} creep{{ report.early.creeps === 1 ? '' : 's' }}</b> died early in the last
        {{ fmtInt(data.global?.waste?.ticks) }} ticks ({{ Object.entries(report.early.roles).map(([k, v]) => `${v} ${k}`).join(', ') }}).
      </p>
    </Panel>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import ApexChart from '../lib/charts.js';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import VitalTile from './VitalTile.vue';
import LeakList from './LeakList.vue';
import Panel from './Panel.vue';
import Meter from './Meter.vue';
import Heatmap from './Heatmap.vue';
import { wasteReport, wasteSeries } from '../lib/waste.js';
import { base, seriesColors } from '../lib/apex.js';
import { fmtCompact, fmtInt, fmtFixed, fmtPct } from '../lib/format.js';

const props = defineProps({
  // energy | cpu
  part: { type: String, default: 'energy' },
  data: { type: Object, required: true },
  history: { type: Array, default: () => [] },
  avgCpu: { type: Number, default: null },
  tickMs: { type: Number, default: null },
  rangeKey: { type: String, default: '' },
});
defineEmits(['open-room']);

const report = computed(() => wasteReport(props.data, { avgCpu: props.avgCpu, history: props.history }));
// A cause that stayed at (or within 1% of the chart's peak of) zero across the
// range is a flat line on the axis: left out of the chart (the leak list
// still names it).
const valOf = (p) => Math.abs(Number(Array.isArray(p) ? p[1] : p?.y ?? p) || 0);
const nonZero = (list) => {
  const all = list || [];
  const peak = Math.max(0, ...all.flatMap((x) => x.data.map(valOf)));
  const floor = Math.max(0.01, peak * 0.01);
  return all.filter((x) => x.data.some((p) => valOf(p) > floor));
};
const series = computed(() => {
  const s = wasteSeries(props.history);
  return { ...s, energy: nonZero(s.energy), cpu: nonZero(s.cpu) };
});
const hasChart = computed(() => (props.part === 'energy' ? series.value.energy.length : series.value.cpu.length) > 0);
// Idle roles worth a bar; the never-idle ones go in one line.
const idleShown = computed(() => report.value.idle.filter((r) => r.share >= 0.005));
const neverIdle = computed(() => report.value.idle.filter((r) => r.share < 0.005).map((r) => r.role));
const perDay = computed(() => (props.tickMs ? 86_400_000 / props.tickMs : null));

const fmt = (v) => (v === null || v === undefined ? '—' : Number(v).toFixed(Math.abs(v) >= 100 ? 0 : 1));
const pctOf = (v, of) => (of ? fmtPct(v / of) : '—');

// By room: each loss cause on one shared scale, the total on its own, and
// harvested darker the less was taken.
const ROOM_COLS = [
  { key: 'harvest', label: 'Harvested', title: 'Harvested against source capacity' },
  { key: 'unharvested', label: 'In sources', title: 'Left in the sources' },
  { key: 'other', label: 'Unaccounted' },
  { key: 'linkLoss', label: 'Links', title: 'Link losses' },
  { key: 'decay', label: 'Decay', title: 'Decaying on the ground' },
  { key: 'total', label: 'Lost', title: 'Lost in all' },
];
const roomRows = computed(() => report.value.rooms.map((r) => ({ key: r.name, label: r.name, sub: `RCL${r.rcl}` })));
const lossMax = computed(() => Math.max(1, ...report.value.rooms.flatMap((r) => [r.unharvested || 0, r.other, r.linkLoss, r.decay])));
const totalMax = computed(() => Math.max(1, ...report.value.rooms.map((r) => r.total)));
const roomCells = computed(() => report.value.rooms.map((r) => {
  const loss = (v, note) => (v === null ? null : { v, t: v / lossMax.value, text: v >= 0.05 ? fmt(v) : '·', note });
  return [
    r.harvestShare === null
      ? { v: r.harvest, t: 0, text: fmt(r.harvest), note: 'source capacity not measured yet' }
      : { v: r.harvestShare, t: 1 - r.harvestShare, text: fmtPct(r.harvestShare), note: `${fmt(r.harvest)} of ${fmt(r.cap)}/t` },
    loss(r.unharvested, 'a tick left in the sources'),
    loss(r.other, 'a tick unaccounted'),
    loss(r.linkLoss, 'a tick lost in links'),
    loss(r.decay, r.dropped ? `a tick; ${fmtCompact(r.dropped)} on the ground` : 'a tick'),
    { v: r.total, t: r.total / totalMax.value, text: fmt(r.total), note: 'a tick lost in all' },
  ];
}));

const topEnergy = computed(() => report.value.energy.items.find((i) => i.kind === 'lost' && i.perTick > 0) || null);

const lostShare = (lost, of, good, warn) => (!of ? 'neutral' : lost / of <= good ? 'good' : lost / of <= warn ? 'warning' : 'critical');

// Each unit's two ratios, as gauges against what comes in (or is used).
const tiles = computed(() => {
  const r = report.value;
  const e = r.energy;
  const c = r.cpu;
  if (props.part === 'energy') {
    return [
      {
        gauge: true, label: 'Energy lost', value: fmt(e.lost), unit: '/t',
        sub: e.potential ? `${pctOf(e.lost, e.potential)} of ${fmt(e.potential)}/t ${e.capKnown ? 'the sources give' : 'coming in'}` : '',
        status: lostShare(e.lost, e.potential, 0.08, 0.15),
        meter: e.potential ? { value: e.lost, max: e.potential, status: lostShare(e.lost, e.potential, 0.08, 0.15), markers: [{ at: e.potential * 0.08, label: '8%: Watch above' }], caption: 'of income' } : null,
      },
      {
        gauge: true, label: 'Energy overhead', value: fmt(e.overhead), unit: '/t',
        sub: 'freight and repairs: the price of running', status: 'neutral',
        meter: e.potential ? { value: e.overhead, max: e.potential, status: 'neutral', caption: 'of income' } : null,
      },
    ];
  }
  return [
    {
      gauge: true, label: 'CPU lost', value: fmtFixed(c.lost), unit: '/t',
      sub: r.measured ? `${pctOf(c.lost, c.used)} of ${fmtFixed(c.used, 1)} used: idle creeps, full bucket` : 'not measured yet',
      status: r.measured ? lostShare(c.lost, c.used, 0.03, 0.08) : 'neutral',
      meter: r.measured && c.used ? { value: c.lost, max: c.used, status: lostShare(c.lost, c.used, 0.03, 0.08), caption: 'of CPU used' } : null,
    },
    {
      gauge: true, label: 'CPU overhead', value: fmtFixed(c.overhead, 1), unit: '/t',
      sub: `${pctOf(c.overhead, c.used)} of the CPU used`, status: 'neutral',
      meter: c.used ? { value: c.overhead, max: c.used, status: 'neutral', caption: 'of CPU used' } : null,
    },
  ];
});

// Every tick of the sources' energy, by fate. Spending beyond the ledger's
// named outs (tower defence, sends) is folded into "other spending".
const flow = computed(() => {
  const e = props.data.global?.energy?.total;
  if (!e) return [];
  const r = report.value;
  const item = (k) => r.energy.items.find((i) => i.key === k)?.perTick || 0;
  const segs = [
    { key: 'upgrade', label: 'Upgrading', value: e.upgrade || 0, cls: 'bg-indigo-500' },
    { key: 'spawn', label: 'Spawning', value: e.spawn || 0, cls: 'bg-slate-600' },
    { key: 'spend', label: 'Other spending', value: (e.build || 0) + (e.towerDefense || 0) + (e.sent || 0), cls: 'bg-slate-400' },
    { key: 'banked', label: 'Banked', value: Math.max(0, e.banked || 0), cls: 'bg-emerald-500' },
    { key: 'overhead', label: 'Overhead', value: r.energy.overhead, cls: 'bg-slate-300' },
    { key: 'lost', label: 'Lost', value: item('other') + item('linkLoss') + item('decay'), cls: 'bg-rose-500' },
    { key: 'unharvested', label: 'Left in sources', value: item('unharvested'), cls: 'bg-rose-300' },
  ];
  return segs.filter((s) => s.value > 0.05);
});
const flowTotal = computed(() => flow.value.reduce((n, s) => n + s.value, 0) || 1);

// Fixed colour per cause, so a cause keeps its colour as others come and go.
// Each chart takes the categorical slots in order (read at build time, so
// the dark steps apply in dark mode).
const CAUSE_SLOT = { unharvested: 0, other: 1, linkLoss: 2, decay: 3, early: 8, idle: 0, overflow: 1 };
const causeColor = (key) => seriesColors()[CAUSE_SLOT[key] ?? 8];
const energyChart = computed(() => base({
  chart: { type: 'area', stacked: true },
  colors: series.value.energy.map((s) => causeColor(s.key)),
  stroke: { width: 1.5 },
  fill: { type: 'solid', opacity: 0.55 },
  yaxis: { min: 0, labels: { formatter: (v) => (v === null ? '' : v.toFixed(0)) } },
  tooltip: { y: { formatter: (v) => (v === null ? '—' : `${v.toFixed(1)}/t`) } },
}));
const cpuChart = computed(() => base({
  colors: series.value.cpu.map((s) => causeColor(s.key)),
  yaxis: { min: 0, labels: { formatter: (v) => (v === null ? '' : v.toFixed(2)) } },
  tooltip: { y: { formatter: (v) => (v === null ? '—' : `${v.toFixed(2)} CPU`) } },
}));
</script>
