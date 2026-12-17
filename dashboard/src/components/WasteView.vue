<template>
  <div class="flex flex-col gap-5">
    <!-- Not everything is measured until the bot reports it. -->
    <div v-if="!report.measured" class="rise flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm text-sky-800">
      <font-awesome-icon :icon="faCircleInfo" class="mt-0.5" />
      <p>
        Showing what the ledger and CPU phases already measure. <b>Energy left in the sources, decay, early deaths, idle creeps
        and CPU lost at a full bucket</b> arrive once the bot's waste metrics (ECO-37) are deployed.
      </p>
    </div>

    <!-- The verdict in a sentence. -->
    <section class="rise card px-5 py-4">
      <p class="text-lg font-extrabold leading-snug text-slate-900">
        Losing <span class="text-rose-600">{{ fmt(report.energy.lost) }} energy</span> a tick<span v-if="report.energy.potential"> ({{ pctOf(report.energy.lost, report.energy.potential) }} of what {{ report.energy.capKnown ? 'the sources give' : 'comes in' }})</span>
        and <span class="text-rose-600">{{ report.cpu.lost.toFixed(2) }} CPU</span>.
      </p>
      <p class="mt-1 text-sm text-slate-500">
        <template v-if="perDay">About <b class="text-slate-700">{{ fmtCompact(report.energy.lost * perDay) }} energy</b> a day.</template>
        <template v-if="topEnergy"> Biggest leak: <b class="text-slate-700">{{ topEnergy.label.toLowerCase() }}</b> ({{ fmt(topEnergy.perTick) }}/t)<span v-if="topEnergy.rooms?.length">, most in {{ topEnergy.rooms.join(', ') }}</span>.</template>
        Overhead on top: {{ fmt(report.energy.overhead) }} energy and {{ report.cpu.overhead.toFixed(1) }} CPU a tick.
      </p>
    </section>

    <section class="rise grid grid-cols-2 gap-3 xl:grid-cols-4" style="animation-delay: 30ms">
      <VitalTile v-for="t in tiles" :key="t.label" v-bind="t" />
    </section>

    <!-- Where the sources' energy goes: used, overhead, lost. -->
    <section v-if="flow.length" class="rise card px-5 py-4" style="animation-delay: 60ms">
      <header class="flex flex-wrap items-baseline gap-x-3">
        <font-awesome-icon :icon="faBolt" class="text-sm text-indigo-500" />
        <h2 class="text-[15px] font-bold text-slate-900">Where the energy goes</h2>
        <span class="text-xs text-slate-500">{{ fmt(flowTotal) }} a tick{{ report.energy.capKnown ? ', if every source were harvested' : ' coming in' }}</span>
      </header>
      <div class="mt-3 flex h-7 w-full gap-0.5 overflow-hidden rounded-lg">
        <div
          v-for="s in flow" :key="s.key"
          class="flex items-center justify-center overflow-hidden text-[11px] font-bold text-snow"
          :class="s.cls"
          :style="{ width: `${(s.value / flowTotal) * 100}%` }"
          :title="`${s.label}: ${fmt(s.value)}/t (${pctOf(s.value, flowTotal)})`"
        ><span v-if="s.value / flowTotal > 0.07" class="truncate px-1">{{ s.label }}</span></div>
      </div>
      <ul class="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <li v-for="s in flow" :key="s.key" class="flex items-center gap-1.5">
          <span class="size-2.5 rounded-sm" :class="s.cls"></span>
          <span class="font-semibold text-slate-700">{{ s.label }}</span>
          <span class="tabular-nums text-slate-500">{{ fmt(s.value) }} · {{ pctOf(s.value, flowTotal) }}</span>
        </li>
      </ul>
    </section>

    <section class="rise grid items-start gap-5 xl:grid-cols-2" style="animation-delay: 90ms">
      <LeakList
        title="Energy leaks" :icon="faBolt" unit="/t" :base="report.energy.potential || 0"
        :subtitle="report.energy.capKnown ? 'a tick, and as a share of what the sources give' : 'a tick, and as a share of what comes in'"
        :items="report.energy.items" @open-room="$emit('open-room', $event)"
      />
      <LeakList
        title="CPU leaks" :icon="faMicrochip" unit="/t" :base="report.cpu.used" :digits="2"
        subtitle="a tick, and as a share of the CPU used"
        :items="report.cpu.items"
      />
    </section>

    <!-- Over the range: are the leaks shrinking? One chart per unit. -->
    <section v-if="series.energy.length || series.cpu.length" :key="`waste-${rangeKey}`" class="rise grid gap-5 xl:grid-cols-2" style="animation-delay: 120ms">
      <Panel v-if="series.energy.length" title="Energy lost over time" subtitle="a tick, stacked by cause" :icon="faChartArea">
        <ApexChart type="area" height="240" :options="energyChart" :series="series.energy" />
      </Panel>
      <Panel v-if="series.cpu.length" title="CPU lost over time" subtitle="a tick" :icon="faChartLine">
        <ApexChart type="line" height="240" :options="cpuChart" :series="series.cpu" />
      </Panel>
    </section>

    <section class="rise grid items-start gap-5 xl:grid-cols-[3fr_2fr]" style="animation-delay: 150ms">
      <Panel title="By room" subtitle="energy a tick lost in each room, biggest first; select a room for its detail" :icon="faTableCells">
        <div class="-mx-5 overflow-x-auto">
          <table class="w-full min-w-[560px] text-sm">
            <thead>
              <tr class="border-y border-slate-100 bg-slate-50/70 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th class="px-4 py-2">Room</th>
                <th class="px-4 py-2">Harvested</th>
                <th class="px-4 py-2 text-right">In sources</th>
                <th class="px-4 py-2 text-right">Unaccounted</th>
                <th class="px-4 py-2 text-right">Links</th>
                <th class="px-4 py-2 text-right">Decay</th>
                <th class="px-4 py-2 text-right">Lost</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in report.rooms" :key="r.name" class="cursor-pointer border-b border-slate-100 hover:bg-slate-50" @click="$emit('open-room', r.name)">
                <td class="px-4 py-2 font-bold text-slate-900">{{ r.name }} <span class="text-[10px] font-extrabold text-slate-400">RCL{{ r.rcl }}</span></td>
                <td class="px-4 py-2">
                  <template v-if="r.harvestShare !== null">
                    <div class="w-24"><Meter :value="r.harvestShare" :max="1" :status="r.harvestShare >= 0.9 ? 'good' : r.harvestShare >= 0.7 ? 'warning' : 'critical'" thin label="harvested" /></div>
                    <div class="mt-0.5 text-[11px] tabular-nums text-slate-500">{{ fmt(r.harvest) }} of {{ fmt(r.cap) }}</div>
                  </template>
                  <span v-else class="tabular-nums text-slate-600">{{ fmt(r.harvest) }}</span>
                </td>
                <td class="px-4 py-2 text-right tabular-nums" :class="cell(r.unharvested)">{{ r.unharvested === null ? '—' : fmt(r.unharvested) }}</td>
                <td class="px-4 py-2 text-right tabular-nums" :class="cell(r.other)">{{ fmt(r.other) }}</td>
                <td class="px-4 py-2 text-right tabular-nums" :class="cell(r.linkLoss)">{{ fmt(r.linkLoss) }}</td>
                <td class="px-4 py-2 text-right tabular-nums" :class="cell(r.decay)" :title="r.dropped ? `${fmtCompact(r.dropped)} on the ground` : ''">{{ fmt(r.decay) }}</td>
                <td class="px-4 py-2 text-right font-extrabold tabular-nums text-slate-900">{{ fmt(r.total) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Idle creeps" subtitle="runs a tick that neither moved nor acted, by role" :icon="faBed">
        <p v-if="!report.idle.length" class="py-6 text-center text-sm text-slate-400">Measured once the bot's ECO-37 change is deployed.</p>
        <ul v-else class="flex flex-col gap-2.5">
          <li v-for="r in report.idle" :key="r.role">
            <div class="flex items-baseline gap-2 text-sm">
              <span class="font-bold text-slate-900">{{ r.role }}</span>
              <span class="text-xs text-slate-400">{{ r.creeps.toFixed(1) }} on average</span>
              <span class="ml-auto font-bold tabular-nums text-slate-900">{{ Math.round(r.share * 100) }}%</span>
              <span class="w-16 text-right text-xs tabular-nums text-slate-500">{{ r.cpu.toFixed(2) }} CPU</span>
            </div>
            <Meter class="mt-1" :value="r.share" :max="1" :status="r.share >= 0.4 ? 'critical' : r.share >= 0.2 ? 'warning' : 'good'" thin :label="`${r.role} idle`" />
          </li>
        </ul>
        <p v-if="report.early && report.early.creeps" class="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <b class="text-slate-700">{{ report.early.creeps }} creep{{ report.early.creeps === 1 ? '' : 's' }}</b> died early in the last
          {{ fmtInt(data.global.waste.ticks) }} ticks ({{ Object.entries(report.early.roles).map(([k, v]) => `${v} ${k}`).join(', ') }}).
        </p>
      </Panel>
    </section>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import ApexChart from 'vue3-apexcharts';
import {
  faBolt, faMicrochip, faCircleInfo, faChartArea, faChartLine, faTableCells, faBed, faFire, faGears,
} from '@fortawesome/free-solid-svg-icons';
import VitalTile from './VitalTile.vue';
import LeakList from './LeakList.vue';
import Panel from './Panel.vue';
import Meter from './Meter.vue';
import { wasteReport, wasteSeries } from '../lib/waste.js';
import { base, PALETTE } from '../lib/apex.js';
import { fmtCompact, fmtInt } from '../lib/format.js';

const props = defineProps({
  data: { type: Object, required: true },
  history: { type: Array, default: () => [] },
  avgCpu: { type: Number, default: null },
  tickMs: { type: Number, default: null },
  rangeKey: { type: String, default: '' },
});
defineEmits(['open-room']);

const report = computed(() => wasteReport(props.data, { avgCpu: props.avgCpu, history: props.history }));
const series = computed(() => wasteSeries(props.history));
const perDay = computed(() => (props.tickMs ? 86_400_000 / props.tickMs : null));

const fmt = (v) => (v === null || v === undefined ? '—' : Number(v).toFixed(Math.abs(v) >= 100 ? 0 : 1));
const pctOf = (v, of) => (of ? `${Math.round((v / of) * 100)}%` : '—');
const cell = (v) => (v === null ? 'text-slate-300' : v >= 5 ? 'font-bold text-rose-600' : v >= 1 ? 'text-amber-600' : 'text-slate-400');

const topEnergy = computed(() => report.value.energy.items.find((i) => i.kind === 'lost' && i.perTick > 0) || null);

const lostShare = (lost, of, good, warn) => (!of ? 'neutral' : lost / of <= good ? 'good' : lost / of <= warn ? 'warning' : 'critical');

const tiles = computed(() => {
  const r = report.value;
  const e = r.energy;
  const c = r.cpu;
  return [
    {
      label: 'Energy lost', icon: faFire, value: fmt(e.lost), unit: '/t',
      sub: e.potential ? `${pctOf(e.lost, e.potential)} of ${fmt(e.potential)}/t ${e.capKnown ? 'the sources give' : 'coming in'}` : '',
      status: lostShare(e.lost, e.potential, 0.08, 0.15),
      meter: e.potential ? { value: e.lost, max: e.potential, status: lostShare(e.lost, e.potential, 0.08, 0.15), markers: [{ at: e.potential * 0.08, label: '8%' }] } : null,
    },
    {
      label: 'Energy overhead', icon: faGears, value: fmt(e.overhead), unit: '/t',
      sub: 'freight and repairs: the price of running', status: 'neutral',
      meter: e.potential ? { value: e.overhead, max: e.potential, status: 'neutral' } : null,
    },
    {
      label: 'CPU lost', icon: faMicrochip, value: c.lost.toFixed(2), unit: '/t',
      sub: r.measured ? `${pctOf(c.lost, c.used)} of ${c.used.toFixed(1)} used: idle creeps, full bucket` : 'not measured yet',
      status: r.measured ? lostShare(c.lost, c.used, 0.03, 0.08) : 'neutral',
      meter: r.measured && c.used ? { value: c.lost, max: c.used, status: lostShare(c.lost, c.used, 0.03, 0.08) } : null,
    },
    {
      label: 'CPU overhead', icon: faGears, value: c.overhead.toFixed(1), unit: '/t',
      sub: `${pctOf(c.overhead, c.used)} of the CPU used`, status: 'neutral',
      meter: c.used ? { value: c.overhead, max: c.used, status: 'neutral' } : null,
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
    { key: 'spawn', label: 'Spawning', value: e.spawn || 0, cls: 'bg-sky-500' },
    { key: 'spend', label: 'Other spending', value: (e.build || 0) + (e.towerDefense || 0) + (e.sent || 0), cls: 'bg-teal-500' },
    { key: 'banked', label: 'Banked', value: Math.max(0, e.banked || 0), cls: 'bg-emerald-500' },
    { key: 'overhead', label: 'Overhead', value: r.energy.overhead, cls: 'bg-slate-400' },
    { key: 'lost', label: 'Lost', value: item('other') + item('linkLoss') + item('decay'), cls: 'bg-rose-500' },
    { key: 'unharvested', label: 'Left in sources', value: item('unharvested'), cls: 'bg-rose-300' },
  ];
  return segs.filter((s) => s.value > 0.05);
});
const flowTotal = computed(() => flow.value.reduce((n, s) => n + s.value, 0) || 1);

// Fixed colour per cause, so a cause keeps its colour as others come and go.
const CAUSE_COLOR = {
  unharvested: PALETTE.orange, other: PALETTE.rose, linkLoss: PALETTE.violet, decay: PALETTE.amber, early: PALETTE.slate,
  idle: PALETTE.indigo, overflow: PALETTE.sky,
};
const energyChart = computed(() => base({
  chart: { type: 'area', stacked: true },
  colors: series.value.energy.map((s) => CAUSE_COLOR[s.key]),
  stroke: { width: 1.5 },
  fill: { type: 'solid', opacity: 0.55 },
  yaxis: { min: 0, labels: { formatter: (v) => (v === null ? '' : v.toFixed(0)) } },
  tooltip: { y: { formatter: (v) => (v === null ? '—' : `${v.toFixed(1)}/t`) } },
}));
const cpuChart = computed(() => base({
  colors: series.value.cpu.map((s) => CAUSE_COLOR[s.key]),
  yaxis: { min: 0, labels: { formatter: (v) => (v === null ? '' : v.toFixed(2)) } },
  tooltip: { y: { formatter: (v) => (v === null ? '—' : `${v.toFixed(2)} CPU`) } },
}));
</script>
