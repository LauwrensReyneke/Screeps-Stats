<template>
  <TransitionRoot :show="open" as="template">
    <Dialog as="div" class="relative z-40" :initialFocus="closeButton" @close="$emit('close')">
      <TransitionChild as="template" enter="ease-out duration-200" enter-from="opacity-0" enter-to="opacity-100" leave="ease-in duration-150" leave-from="opacity-100" leave-to="opacity-0">
        <div class="fixed inset-0 bg-ink/40 backdrop-blur-[2px]" />
      </TransitionChild>

      <div class="fixed inset-0 overflow-hidden">
        <div class="absolute inset-y-0 right-0 flex max-w-full pl-10">
          <TransitionChild as="template" enter="transform transition ease-out duration-250" enter-from="translate-x-full" enter-to="translate-x-0" leave="transform transition ease-in duration-200" leave-from="translate-x-0" leave-to="translate-x-full">
            <DialogPanel class="flex w-screen max-w-2xl flex-col bg-slate-50 shadow-2xl">
              <template v-if="room">
                <!-- header -->
                <div class="flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-6 py-4">
                  <div>
                    <DialogTitle class="flex items-center gap-2 text-lg font-extrabold text-slate-900">
                      {{ room.name }}
                      <span v-if="room.owned && room.rcl" class="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-extrabold text-indigo-700">RCL {{ room.rcl }}</span>
                      <span v-if="!room.owned" class="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-500">remote</span>
                    </DialogTitle>
                    <p class="text-xs text-slate-500">{{ room.shard }} · {{ series.length }} points in range</p>
                  </div>
                  <div class="flex items-center gap-2">
                    <a :href="`https://screeps.com/a/#!/room/${room.shard}/${room.name}`" target="_blank" rel="noopener"
                       class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:border-slate-300 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300">
                      Open in game <font-awesome-icon :icon="faArrowUpRightFromSquare" class="text-[10px]" />
                    </a>
                    <button ref="closeButton" type="button" class="flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300" aria-label="Close" @click="$emit('close')">
                      <font-awesome-icon :icon="faXmark" />
                    </button>
                  </div>
                </div>

                <div class="flex-1 space-y-4 overflow-y-auto px-6 py-5">
                  <!-- distress -->
                  <div v-if="room.distress?.length" class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3">
                    <p class="text-sm font-bold text-rose-700"><font-awesome-icon :icon="faHeartPulse" class="mr-1.5" />Distressed</p>
                    <ul class="mt-1 list-inside list-disc text-sm text-rose-700/90">
                      <li v-for="d in room.distress" :key="d">{{ d }}</li>
                    </ul>
                  </div>

                  <!-- Everything known about the room now, in one place: its state
                       and why, what is coming, its budget, its waste, its rebuild. -->
                  <section v-if="extras" class="card px-4 py-3">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold" :class="LEVEL[extras.level].chip">
                        <font-awesome-icon :icon="LEVEL[extras.level].icon" class="text-[10px]" />{{ LEVEL[extras.level].word }}
                      </span>
                      <span class="text-sm font-bold text-slate-900">{{ extras.reasons.length ? extras.reasons.join(' · ') : 'Healthy' }}</span>
                    </div>
                    <ul v-if="extras.alerts.length || extras.unusual.length || extras.forecasts.length" class="mt-2 space-y-1 text-xs">
                      <li v-for="a in extras.alerts" :key="a.title" class="flex items-start gap-1.5 text-slate-700">
                        <font-awesome-icon :icon="faBell" class="mt-0.5 text-[10px] text-amber-500" />{{ a.title }} <span class="text-slate-400">· {{ a.detail }}</span>
                      </li>
                      <li v-for="f in extras.forecasts" :key="f.key" class="flex items-start gap-1.5 text-slate-700">
                        <font-awesome-icon :icon="faHourglassHalf" class="mt-0.5 text-[10px] text-indigo-500" />{{ f.label }} in {{ fmtDuration(f.inMs) }} <span class="text-slate-400">· {{ f.detail }}</span>
                      </li>
                      <li v-for="u in extras.unusual" :key="u.key" class="flex items-start gap-1.5" :class="u.bad ? 'text-rose-700' : 'text-emerald-700'">
                        <font-awesome-icon :icon="faWaveSquare" class="mt-0.5 text-[10px]" />{{ u.text }}
                      </li>
                    </ul>

                    <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                      <div v-if="extras.budget">
                        <dt class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Budget</dt>
                        <dd class="text-sm font-bold tabular-nums text-slate-900">{{ extras.budget.allowance.toFixed(1) }}/t</dd>
                        <dd class="text-[11px] text-slate-500">income {{ extras.budget.income.toFixed(1) }}, upkeep {{ extras.budget.upkeep.toFixed(1) }}</dd>
                      </div>
                      <div v-if="extras.budget">
                        <dt class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Bank vs target</dt>
                        <dd class="text-sm font-bold tabular-nums text-slate-900">{{ fmtCompact(extras.budget.bank) }} / {{ fmtCompact(extras.budget.target) }}</dd>
                        <dd class="text-[11px] text-slate-500">{{ extras.budget.bank >= extras.budget.target ? 'surplus to upgrading' : 'saving' }}</dd>
                      </div>
                      <div v-if="extras.waste">
                        <dt class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Energy lost</dt>
                        <dd class="text-sm font-bold tabular-nums text-slate-900">{{ extras.waste.total.toFixed(1) }}/t</dd>
                        <dd class="text-[11px] text-slate-500">{{ wasteLine }}</dd>
                      </div>
                      <div v-if="extras.upgraders && extras.upgraders.upgradeShare !== null">
                        <dt class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Upgrader time</dt>
                        <dd class="text-sm font-bold tabular-nums text-slate-900">{{ Math.round(extras.upgraders.upgradeShare * 100) }}% upgrading</dd>
                        <dd class="text-[11px] text-slate-500">{{ upgraderLine }}</dd>
                      </div>
                      <div v-if="extras.spawnBusy !== null && extras.spawnBusy !== undefined">
                        <dt class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Spawns busy</dt>
                        <dd class="text-sm font-bold tabular-nums" :class="extras.spawnBusy >= 0.85 ? 'text-amber-600' : 'text-slate-900'">{{ Math.round(extras.spawnBusy * 100) }}%</dd>
                        <dd class="text-[11px] text-slate-500">{{ extras.spawnBusy >= 0.85 ? 'cannot spawn much faster' : 'room to spawn more' }}</dd>
                      </div>
                      <div v-if="extras.mineral">
                        <dt class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Mineral {{ extras.mineral.type }}</dt>
                        <dd class="text-sm font-bold tabular-nums" :class="extras.mineral.level === 'warning' ? 'text-amber-600' : 'text-slate-900'">{{ extras.mineral.state }}</dd>
                        <dd class="text-[11px] text-slate-500">{{ fmtCompact(extras.mineral.amount) }} left, {{ fmtCompact(extras.mineral.stock) }} held</dd>
                      </div>
                      <div v-if="extras.waste && extras.waste.harvestShare !== null">
                        <dt class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Harvested</dt>
                        <dd class="text-sm font-bold tabular-nums text-slate-900">{{ Math.round(extras.waste.harvestShare * 100) }}%</dd>
                        <dd class="text-[11px] text-slate-500">{{ extras.waste.harvest.toFixed(1) }} of {{ extras.waste.cap }}/t</dd>
                      </div>
                    </dl>

                    <div v-if="extras.rebuild" class="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 text-xs">
                      <font-awesome-icon :icon="faRulerCombined" class="text-indigo-500" />
                      <span class="font-bold text-slate-900">Rebuild: {{ extras.rebuild.step === 'moving' ? `moving, ${extras.rebuild.phase || extras.rebuild.stage}` : extras.rebuild.step }}</span>
                      <span class="text-slate-500">{{ extras.rebuild.left ?? '?' }} structures{{ extras.rebuild.moveEnergy ? `, ${fmtCompact(extras.rebuild.moveEnergy)} energy` : '' }}{{ extras.rebuild.score !== null ? ` · audit ${extras.rebuild.score}/100` : '' }}</span>
                      <span v-if="extras.rebuild.stalled" class="font-bold text-amber-700">stalled</span>
                      <button type="button" class="ml-auto font-bold text-indigo-600 hover:underline" @click="$emit('layout', room.name)">Plan and map →</button>
                    </div>
                  </section>

                  <!-- headline gauges -->
                  <div v-if="gauges.length" class="grid grid-cols-3 gap-3">
                    <GaugeChart v-for="g in gauges" :key="g.label" v-bind="g" />
                  </div>

                  <!-- facts, each with its trend over the range -->
                  <dl class="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div v-for="f in facts" :key="f.label" class="card flex flex-col overflow-hidden px-3 pt-2.5">
                      <dt class="text-[11px] font-bold uppercase tracking-wider text-slate-400">{{ f.label }}</dt>
                      <dd class="mt-0.5 text-lg font-extrabold tabular-nums text-slate-900">{{ f.value }}</dd>
                      <dd v-if="f.sub" class="text-[11px] text-slate-500">{{ f.sub }}</dd>
                      <div class="-mx-3 mt-auto h-9 pt-1">
                        <ApexChart v-if="f.spark && f.spark.length > 2" type="area" height="32" :options="sparkFor(f.color)" :series="[{ name: f.label, data: f.spark }]" />
                      </div>
                    </div>
                  </dl>

                  <!-- small multiples: one measure per chart, one time axis -->
                  <div v-if="series.length > 1" class="grid gap-3 sm:grid-cols-2">
                    <div v-for="c in smallCharts" :key="`${c.key}-${idOf(c.options)}`" class="card px-3 pt-3">
                      <h3 class="text-sm font-bold text-slate-900">{{ c.label }}</h3>
                      <p class="text-[11px] text-slate-500">{{ c.note }}</p>
                      <ApexChart type="area" height="150" :options="c.options" :series="c.series" />
                    </div>
                  </div>
                  <EmptyChart v-else :height="200" />

                  <!-- population -->
                  <div v-if="roleEntries.length" class="card px-4 py-3">
                    <h3 class="text-sm font-bold text-slate-900">Creeps by role</h3>
                    <ApexChart type="bar" :height="Math.max(140, roleEntries.length * 26)" :options="roleOptions" :series="roleSeries" />
                  </div>
                </div>
              </template>
            </DialogPanel>
          </TransitionChild>
        </div>
      </div>
    </Dialog>
  </TransitionRoot>
</template>

<script setup>
import { computed, ref } from 'vue';
import ApexChart from 'vue3-apexcharts';
import { Dialog, DialogPanel, DialogTitle, TransitionRoot, TransitionChild } from '@headlessui/vue';
import {
  faArrowUpRightFromSquare, faXmark, faHeartPulse, faBell, faHourglassHalf, faWaveSquare, faRulerCombined,
  faCircleCheck, faTriangleExclamation, faCircleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import EmptyChart from './EmptyChart.vue';
import GaugeChart from './GaugeChart.vue';
import { base, idOf, PALETTE, sparkline, stableOptions } from '../lib/apex.js';
import { fmtCompact, fmtDuration, fmtInt } from '../lib/format.js';
import { progressEta, storedEnergy, CONTROLLER_DOWNGRADE } from '../lib/derive.js';

const props = defineProps({
  open: { type: Boolean, default: false },
  room: { type: Object, default: null },
  series: { type: Array, default: () => [] },
  // { level, reasons, alerts, forecasts, unusual, budget, waste, rebuild } (App)
  extras: { type: Object, default: null },
});
defineEmits(['close', 'layout']);

const LEVEL = {
  good: { word: 'OK', chip: 'bg-emerald-100 text-emerald-700', icon: faCircleCheck },
  warning: { word: 'Watch', chip: 'bg-amber-100 text-amber-700', icon: faTriangleExclamation },
  critical: { word: 'Act', chip: 'bg-rose-100 text-rose-700', icon: faCircleExclamation },
};
// The upgraders' lost time in a few words: the act that took most of it.
const upgraderLine = computed(() => {
  const t = props.extras?.upgraders;
  if (!t) return '';
  const bits = [`${t.upgraders.toFixed(1)} upgraders`];
  if (t.lost && t.lost.share >= 0.03) bits.push(`${t.lost.label.toLowerCase()} ${Math.round(t.lost.share * 100)}%`);
  if (t.absent >= 0.03) bits.push(`none ${Math.round(t.absent * 100)}% of the time`);
  return bits.join(', ');
});

const wasteLine = computed(() => {
  const w = props.extras?.waste;
  if (!w) return '';
  const parts = [['in sources', w.unharvested], ['unaccounted', w.other], ['links', w.linkLoss], ['decay', w.decay]]
    .filter(([, v]) => v >= 0.1).sort((a, b) => b[1] - a[1]).slice(0, 2);
  return parts.length ? parts.map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ') : 'nothing to speak of';
});

const closeButton = ref(null);

const eta = computed(() => progressEta(props.series, { progress: 'controller_progress', total: 'controller_progress_total', level: 'rcl' }));

const facts = computed(() => {
  const r = props.room;
  if (!r) return [];
  const out = [
    { label: 'Stored', value: fmtCompact(storedEnergy(r)), sub: `storage ${fmtCompact(r.storageEnergy)} · terminal ${fmtCompact(r.terminalEnergy)}`,
      spark: props.series.map((p) => [p.ts, Math.round(storedEnergy(p))]), color: PALETTE.indigo },
    { label: 'Spawn energy', value: r.energyCapacity ? `${Math.round((r.energy / r.energyCapacity) * 100)}%` : '—', sub: `${fmtInt(r.energy)} / ${fmtInt(r.energyCapacity)}`,
      spark: props.series.map((p) => [p.ts, p.energy_cap ? Math.round((p.energy / p.energy_cap) * 100) : 0]), color: PALETTE.emerald },
    { label: 'Creeps', value: fmtInt(r.creeps), sub: `${r.spawns} spawn${r.spawns === 1 ? '' : 's'}`,
      spark: at('creeps').map(([t, v]) => [t, Math.round(v)]), color: PALETTE.sky },
  ];
  if (r.owned && r.rcl) {
    out.push({
      label: 'Next RCL',
      value: r.rcl >= 8 ? 'max' : (eta.value?.msLeft ? fmtDuration(eta.value.msLeft) : '—'),
      sub: r.controllerProgressTotal ? `${Math.round((r.controllerProgress / r.controllerProgressTotal) * 100)}% of ${fmtCompact(r.controllerProgressTotal)}` : '',
    });
    const full = CONTROLLER_DOWNGRADE[r.rcl];
    out.push({ label: 'Downgrade timer', value: fmtCompact(r.ticksToDowngrade), sub: full ? `${Math.round((r.ticksToDowngrade / full) * 100)}% of full` : '',
      spark: at('ticks_to_downgrade'), color: PALETTE.amber });
  }
  if (r.towerCount > 0) {
    const avg = r.towerEnergy / r.towerCount;
    out.push({ label: 'Towers', value: `${Math.round((avg / 1000) * 100)}%`, sub: `${fmtInt(r.towerEnergy)} energy in ${r.towerCount}`,
      spark: at('tower_energy'), color: PALETTE.rose });
  }
  if (r.owned) {
    out.push({ label: 'Upgrading', value: r.upgradePerTick ? `${r.upgradePerTick.toFixed(1)}/tick` : '—', sub: r.gclFocus ? 'GCL focus' : (r.policy || ''),
      spark: at('upgrade_per_tick'), color: PALETTE.violet });
    if (r.upgradeWork > 0 || r.boostLab) {
      out.push({
        label: 'Boosted',
        value: r.upgradeWork ? `${Math.round((r.boostedWork / r.upgradeWork) * 100)}%` : '—',
        sub: `${r.boostedWork}/${r.upgradeWork} WORK · ${fmtCompact(r.boostStock)} compound${r.boostLab ? '' : ' · no boost lab'}`,
      });
    }
  }
  out.push({ label: 'Room CPU', value: r.cpuTotal ? r.cpuTotal.toFixed(2) : '—', sub: r.safeModeAvailable ? `${r.safeModeAvailable} safe modes` : '',
    spark: at('room_cpu'), color: PALETTE.sky });
  return out;
});

// ── trends ──────────────────────────────────────────────────────────────────
// lib.economy: storage plus the terminal above its 5K market reserve.
const TERMINAL_RESERVE = 5000;
// lib.budget BANK_TARGET (ECO-30).
const BANK_TARGET = 10000;
const usableOf = (p) => (Number(p.storage_energy ?? p.storageEnergy) || 0)
  + Math.max(0, (Number(p.terminal_energy ?? p.terminalEnergy) || 0) - TERMINAL_RESERVE);
const at = (key) => props.series.map((p) => [p.ts, Number(p[key]) || 0]);

function sparkFor(color) {
  return sparkline(color);
}

// Stretches in deficit, shaded on the energy chart.
const deficitBands = computed(() => {
  const out = [];
  let start = null;
  const s = props.series;
  s.forEach((p, i) => {
    const short = p.policy === 'deficit' || p.policy === 'bootstrap';
    if (short && start === null) start = p.ts;
    if ((!short || i === s.length - 1) && start !== null) {
      out.push({ x: start, x2: p.ts, fillColor: PALETTE.rose, opacity: 0.1, borderColor: 'transparent' });
      start = null;
    }
  });
  return out;
});

const smallCharts = computed(() => {
  const r = props.room || {};
  const s = props.series;
  const ts = s.map((p) => p.ts);
  const x = ts.length ? { min: Math.min(...ts), max: Math.max(...ts) } : {};
  const opts = (color, extra = {}) => base({
    chart: { group: 'room-time', id: `room-${color}` },
    colors: [color],
    stroke: { width: 2 },
    fill: { type: 'gradient', gradient: { opacityFrom: 0.3, opacityTo: 0.03 } },
    xaxis: { ...x, labels: { datetimeUTC: false, style: { fontSize: '10px' } } },
    legend: { show: false },
    ...extra,
  });
  const line = (y, text, color) => ({ y, borderColor: color, strokeDashArray: 4,
    label: { text, position: 'left', textAnchor: 'start', offsetX: 6, borderColor: 'transparent', style: { color, background: 'transparent', fontWeight: 700, fontSize: '10px' } } });
  const out = [];
  if (r.owned) {
    out.push({
      key: 'usable', label: 'Usable energy', note: 'storage + terminal over its 5K reserve; red where the room was in deficit',
      series: [{ name: 'Usable', data: s.map((p) => [p.ts, Math.round(usableOf(p))]) }],
      options: opts(PALETTE.indigo, {
        // Up to at least 15K, so the 10K bank target is always in view.
        yaxis: { min: 0, max: Math.max(BANK_TARGET * 1.5, ...s.map((p) => usableOf(p))), tickAmount: 3,
          labels: { minWidth: 34, formatter: (v) => fmtCompact(v) } },
        annotations: { xaxis: deficitBands.value, yaxis: [line(BANK_TARGET, 'bank target 10K', PALETTE.amber)] },
        tooltip: { y: { formatter: (v) => fmtInt(v) } },
      }),
    });
    out.push({
      key: 'upgrade', label: 'Upgrade per tick', note: r.rcl >= 8 ? 'an RCL8 controller takes at most 15' : 'controller progress per tick',
      series: [{ name: 'Upgrade', data: at('upgrade_per_tick').map(([t, v]) => [t, +v.toFixed(1)]) }],
      options: opts(PALETTE.violet, {
        yaxis: { min: 0, ...(r.rcl >= 8 ? { max: 16 } : {}), tickAmount: 4, labels: { minWidth: 34, formatter: (v) => v.toFixed(0) } },
        annotations: r.rcl >= 8 ? { yaxis: [line(15, 'cap 15', PALETTE.slate)] } : {},
        tooltip: { y: { formatter: (v) => `${v}/tick` } },
      }),
    });
  }
  out.push({
    key: 'fill', label: 'Spawn energy', note: 'extensions and spawns filled',
    series: [{ name: 'Filled', data: s.map((p) => [p.ts, p.energy_cap ? +((p.energy / p.energy_cap) * 100).toFixed(0) : 0]) }],
    options: opts(PALETTE.emerald, {
      yaxis: { min: 0, max: 100, tickAmount: 2, labels: { minWidth: 34, formatter: (v) => `${Math.round(v)}%` } },
      tooltip: { y: { formatter: (v) => `${v}%` } },
    }),
  });
  out.push({
    key: 'cpu', label: 'Room CPU', note: 'creeps, spawns, towers and labs here',
    series: [{ name: 'CPU', data: at('room_cpu').map(([t, v]) => [t, +v.toFixed(2)]) }],
    options: opts(PALETTE.sky, {
      yaxis: { min: 0, tickAmount: 3, labels: { minWidth: 34, formatter: (v) => v.toFixed(1) } },
      tooltip: { y: { formatter: (v) => v.toFixed(2) } },
    }),
  });
  return out;
});

// ── gauges ──────────────────────────────────────────────────────────────────
const gauges = computed(() => {
  const r = props.room;
  if (!r || !r.owned) return [];
  const usable = usableOf(r);
  const out = [{
    label: 'Usable energy', value: usable, max: BANK_TARGET * 3, display: fmtCompact(usable),
    caption: r.policy === 'deficit' ? 'in deficit (emergency)'
      : `${usable < BANK_TARGET ? 'refilling to' : 'over'} the 10K target${r.budget ? ` · ${Number(r.budget.allowance).toFixed(1)}/t allowed` : ''}`,
    status: r.policy === 'deficit' ? 'critical' : usable < BANK_TARGET ? 'warning' : 'good',
  }];
  const cap = r.rcl >= 8 ? 15 : Math.max(1, r.upgradeWork || 0, r.upgradePerTick || 0);
  const up = Number(r.upgradePerTick) || 0;
  out.push({
    label: 'Upgrade rate', value: up, max: cap, display: `${up.toFixed(1)}/t`,
    caption: r.rcl >= 8 ? 'of the 15 cap' : `${r.upgradeWork || 0} WORK`,
    status: up / cap >= 0.8 ? 'good' : up / cap >= 0.4 ? 'warning' : 'critical',
  });
  if (r.upgradeWork > 0) {
    const share = r.boostedWork / r.upgradeWork;
    out.push({
      label: 'Boosted', value: r.boostedWork, max: r.upgradeWork, display: `${Math.round(share * 100)}%`,
      caption: `${r.boostedWork} of ${r.upgradeWork} WORK`, status: share >= 0.75 ? 'good' : share > 0 ? 'warning' : 'critical',
    });
  } else {
    const fill = r.energyCapacity ? r.energy / r.energyCapacity : 0;
    out.push({
      label: 'Spawn energy', value: r.energy, max: Math.max(1, r.energyCapacity), display: `${Math.round(fill * 100)}%`,
      caption: `${fmtInt(r.energy)} / ${fmtInt(r.energyCapacity)}`, status: fill >= 0.5 ? 'good' : fill >= 0.25 ? 'warning' : 'critical',
    });
  }
  return out;
});

const roleEntries = computed(() => Object.entries(props.room?.creepsByRole || {}).sort((a, b) => b[1] - a[1]));
const roleSeries = computed(() => [{ name: 'Creeps', data: roleEntries.value.map(([, c]) => c) }]);
const roleOptions = stableOptions(() => base({
  chart: { type: 'bar' },
  plotOptions: { bar: { horizontal: true, borderRadius: 3, barHeight: '60%' } },
  colors: [PALETTE.indigo],
  // Whole creeps only: one tick per creep, so no repeated labels.
  xaxis: { type: 'category', categories: roleEntries.value.map(([r]) => r), tickAmount: Math.max(1, ...roleEntries.value.map(([, c]) => c)),
    labels: { formatter: (v) => Math.round(v) } },
  dataLabels: { enabled: true, style: { fontSize: '11px', fontWeight: 700 } },
  grid: { yaxis: { lines: { show: false } } },
  legend: { show: false },
}));
</script>
