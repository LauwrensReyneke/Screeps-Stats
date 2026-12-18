<template>
  <TransitionRoot :show="open" as="template">
    <Dialog as="div" class="relative z-40" :initialFocus="closeButton" @close="$emit('close')">
      <TransitionChild as="template" enter="ease-out duration-200" enter-from="opacity-0" enter-to="opacity-100" leave="ease-in duration-150" leave-from="opacity-100" leave-to="opacity-0">
        <div class="fixed inset-0 bg-ink/25" />
      </TransitionChild>

      <div class="fixed inset-0 overflow-hidden">
        <div class="absolute inset-y-0 right-0 flex max-w-full sm:pl-10">
          <TransitionChild as="template" enter="transform transition ease-out duration-250" enter-from="translate-x-full" enter-to="translate-x-0" leave="transform transition ease-in duration-200" leave-from="translate-x-0" leave-to="translate-x-full">
            <DialogPanel class="flex w-screen max-w-2xl flex-col border-l border-slate-200 bg-canvas shadow-2xl">
              <template v-if="room">
                <!-- header -->
                <div class="flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-6 py-4">
                  <div>
                    <DialogTitle class="flex items-center gap-2.5">
                      <span class="font-mono text-[17px] font-semibold text-slate-900">{{ room.name }}</span>
                      <span v-if="room.owned && room.rcl" class="rounded-md border border-slate-200 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">RCL {{ room.rcl }}</span>
                      <span v-if="!room.owned" class="rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-500">remote</span>
                      <StatusPill v-if="extras" :level="extras.level" />
                    </DialogTitle>
                    <p class="mt-0.5 text-[12px] text-slate-500"><span class="font-mono">{{ room.shard }}</span> · {{ series.length }} points in range<span v-if="room.policy"> · {{ room.policy }}</span></p>
                  </div>
                  <div class="flex items-center gap-2">
                    <a :href="`https://screeps.com/a/#!/room/${room.shard}/${room.name}`" target="_blank" rel="noopener"
                       class="btn-outline px-2.5 sm:px-3" :aria-label="`Open ${room.name} in game`">
                      <span class="hidden sm:inline">Open in game</span> <font-awesome-icon :icon="faArrowUpRightFromSquare" class="text-[10px]" />
                    </a>
                    <button ref="closeButton" type="button" class="btn-icon" aria-label="Close (Esc)" title="Close (Esc)" @click="$emit('close')">
                      <font-awesome-icon :icon="faXmark" />
                    </button>
                  </div>
                </div>

                <div class="flex-1 space-y-4 overflow-y-auto px-6 py-6">
                  <!-- distress -->
                  <div v-if="room.distress?.length" class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3">
                    <p class="text-[13px] font-medium text-rose-700"><font-awesome-icon :icon="faHeartPulse" class="mr-1.5" />Distressed</p>
                    <ul class="mt-1 list-inside list-disc text-[13px] text-rose-700/90">
                      <li v-for="d in room.distress" :key="d">{{ d }}</li>
                    </ul>
                  </div>

                  <!-- Everything known about the room now, in one place: its state
                       and why, what is coming, its budget, its waste, its rebuild. -->
                  <section v-if="extras" class="card px-4 py-3">
                    <p class="text-[13px] font-medium text-slate-900">{{ extras.reasons.length ? extras.reasons.join(' · ') : 'Healthy: nothing flagged' }}</p>
                    <ul v-if="extras.alerts.length || extras.unusual.length || extras.forecasts.length" class="mt-2 space-y-1 text-xs">
                      <li v-for="a in extras.alerts" :key="a.title" class="flex items-start gap-1.5 text-slate-700">
                        <font-awesome-icon :icon="faBell" class="mt-0.5 text-[10px] text-slate-400" />{{ a.title }} <span class="text-slate-400">· {{ a.detail }}</span>
                      </li>
                      <li v-for="f in extras.forecasts" :key="f.key" class="flex items-start gap-1.5 text-slate-700">
                        <font-awesome-icon :icon="faHourglassHalf" class="mt-0.5 text-[10px] text-slate-400" />{{ f.label }} in {{ fmtDuration(f.inMs) }} <span class="text-slate-400">· {{ f.detail }}</span>
                      </li>
                      <li v-for="u in extras.unusual" :key="u.key" class="flex items-start gap-1.5" :class="u.bad ? 'text-rose-700' : 'text-emerald-700'">
                        <font-awesome-icon :icon="faWaveSquare" class="mt-0.5 text-[10px]" />{{ u.text }}
                      </li>
                    </ul>

                    <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                      <div v-if="extras.budget">
                        <dt class="text-[11px] text-slate-500">Budget</dt>
                        <dd class="text-[13px] font-medium text-slate-900">{{ extras.budget.allowance.toFixed(1) }}/t</dd>
                        <dd class="text-[11px] text-slate-500">income {{ extras.budget.income.toFixed(1) }}, upkeep {{ extras.budget.upkeep.toFixed(1) }}</dd>
                      </div>
                      <div v-if="extras.budget">
                        <dt class="text-[11px] text-slate-500">Bank vs target</dt>
                        <dd class="text-[13px] font-medium text-slate-900">{{ fmtCompact(extras.budget.bank) }} / {{ fmtCompact(extras.budget.target) }}</dd>
                        <dd class="text-[11px] text-slate-500">{{ extras.budget.bank >= extras.budget.target ? 'surplus to upgrading' : 'saving' }}</dd>
                      </div>
                      <div v-if="extras.waste">
                        <dt class="text-[11px] text-slate-500">Energy lost</dt>
                        <dd class="text-[13px] font-medium text-slate-900">{{ extras.waste.total.toFixed(1) }}/t</dd>
                        <dd class="text-[11px] text-slate-500">{{ wasteLine }}</dd>
                      </div>
                      <div v-if="extras.upgraders && extras.upgraders.upgradeShare !== null">
                        <dt class="text-[11px] text-slate-500">Upgrader time</dt>
                        <dd class="text-[13px] font-medium text-slate-900">{{ Math.round(extras.upgraders.upgradeShare * 100) }}% upgrading</dd>
                        <dd class="text-[11px] text-slate-500">{{ upgraderLine }}</dd>
                      </div>
                      <div v-if="extras.spawnBusy !== null && extras.spawnBusy !== undefined">
                        <dt class="text-[11px] text-slate-500">Spawns busy</dt>
                        <dd class="text-[13px] font-medium" :class="extras.spawnBusy >= 0.85 ? 'text-amber-600' : 'text-slate-900'">{{ Math.round(extras.spawnBusy * 100) }}%</dd>
                        <dd class="text-[11px] text-slate-500">{{ extras.spawnBusy >= 0.85 ? 'cannot spawn much faster' : 'room to spawn more' }}</dd>
                      </div>
                      <div v-if="extras.mineral">
                        <dt class="text-[11px] text-slate-500">Mineral {{ extras.mineral.type }}</dt>
                        <dd class="text-[13px] font-medium" :class="extras.mineral.level === 'warning' ? 'text-amber-600' : 'text-slate-900'">{{ extras.mineral.state }}</dd>
                        <dd class="text-[11px] text-slate-500">{{ fmtCompact(extras.mineral.amount) }} left, {{ fmtCompact(extras.mineral.stock) }} held</dd>
                      </div>
                      <!-- From the old facts grid, the ones nothing else here shows; the
                           downgrade timer and towers only when they are low. -->
                      <div v-if="room.rcl && room.rcl < 8">
                        <dt class="text-[11px] text-slate-500">Next RCL</dt>
                        <dd class="text-[13px] font-medium text-slate-900">{{ eta?.msLeft ? `in ${fmtDuration(eta.msLeft)}` : 'measuring' }}</dd>
                        <dd class="text-[11px] text-slate-500">{{ room.controllerProgressTotal ? `${Math.round((room.controllerProgress / room.controllerProgressTotal) * 100)}% of ${fmtCompact(room.controllerProgressTotal)}` : '' }}</dd>
                      </div>
                      <div v-if="downgradeLow">
                        <dt class="text-[11px] text-slate-500">Downgrade timer</dt>
                        <dd class="text-[13px] font-medium text-amber-700">{{ fmtCompact(room.ticksToDowngrade) }} ticks</dd>
                        <dd class="text-[11px] text-slate-500">{{ downgradeLow }}% of full</dd>
                      </div>
                      <div v-if="towersAvg !== null && towersAvg < 500">
                        <dt class="text-[11px] text-slate-500">Towers</dt>
                        <dd class="text-[13px] font-medium text-amber-700">{{ Math.round(towersAvg) }} energy each</dd>
                        <dd class="text-[11px] text-slate-500">{{ fmtInt(room.towerEnergy) }} in {{ room.towerCount }}</dd>
                      </div>
                      <div v-if="room.safeModeAvailable || room.safeMode">
                        <dt class="text-[11px] text-slate-500">Safe mode</dt>
                        <dd class="text-[13px] font-medium text-slate-900">{{ room.safeMode ? `active, ${fmtCompact(room.safeMode)} ticks` : `${room.safeModeAvailable} available` }}</dd>
                      </div>
                      <div v-if="extras.waste && extras.waste.harvestShare !== null">
                        <dt class="text-[11px] text-slate-500">Harvested</dt>
                        <dd class="text-[13px] font-medium text-slate-900">{{ Math.round(extras.waste.harvestShare * 100) }}%</dd>
                        <dd class="text-[11px] text-slate-500">{{ extras.waste.harvest.toFixed(1) }} of {{ extras.waste.cap }}/t</dd>
                      </div>
                    </dl>

                    <div v-if="extras.rebuild" class="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2.5 text-xs">
                      <font-awesome-icon :icon="faRulerCombined" class="text-slate-400" />
                      <span class="font-medium text-slate-900">Rebuild: {{ extras.rebuild.step === 'moving' ? `moving, ${extras.rebuild.phase || extras.rebuild.stage}` : extras.rebuild.step }}</span>
                      <span class="text-slate-500">{{ extras.rebuild.left ?? '?' }} structures{{ extras.rebuild.moveEnergy ? `, ${fmtCompact(extras.rebuild.moveEnergy)} energy` : '' }}{{ extras.rebuild.score !== null ? ` · audit ${extras.rebuild.score}/100` : '' }}</span>
                      <span v-if="extras.rebuild.stalled" class="font-medium text-amber-700">stalled</span>
                      <button type="button" class="btn-outline ml-auto h-7 px-2 text-[12px]" @click="$emit('layout', room.name)">Plan and map →</button>
                    </div>
                  </section>

                  <!-- headline ratios, each against its limit -->
                  <div v-if="gauges.length" class="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200">
                    <div v-for="g in gauges" :key="g.label" class="flex flex-col items-center bg-white px-3 pb-3 pt-3 text-center">
                      <p class="flex w-full items-center justify-between gap-2 text-[12px] text-slate-500">{{ g.label }}<StatusPill v-if="g.status !== 'good'" :level="g.status" quiet /></p>
                      <Gauge class="mt-2" size="md" :value="g.value" :max="g.max" :status="g.status" :markers="g.markers || []" :label="g.label" :display="g.display" />
                      <p class="mt-1 w-full truncate text-[11px] text-slate-500" :title="g.caption">{{ g.caption }}</p>
                    </div>
                  </div>

                  <!-- Remote and scouted rooms: what is known (owned rooms have the
                       summary, gauges and charts instead). -->
                  <dl v-if="facts.length" class="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-3">
                    <div v-for="f in facts" :key="f.label" class="bg-white px-4 py-3">
                      <dt class="text-[12px] text-slate-500">{{ f.label }}</dt>
                      <dd class="mt-0.5 text-[17px] font-semibold tracking-tight text-slate-900">{{ f.value }}</dd>
                      <dd v-if="f.sub" class="mt-0.5 text-[11px] text-slate-500">{{ f.sub }}</dd>
                    </div>
                  </dl>

                  <!-- small multiples: one measure per chart, one time axis -->
                  <div v-if="series.length > 1" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div v-for="c in smallCharts" :key="`${c.key}-${idOf(c.options)}`" class="card px-3 pt-3">
                      <h3 class="px-1 text-[13px] font-medium text-slate-900">{{ c.label }}</h3>
                      <p class="px-1 text-[11px] text-slate-500">{{ c.note }}</p>
                      <ApexChart :type="c.type || 'line'" height="150" :options="c.options" :series="c.series" />
                    </div>
                  </div>
                  <EmptyChart v-else :height="200" />

                  <!-- population -->
                  <div v-if="roleEntries.length" class="card px-4 py-3">
                    <h3 class="text-[13px] font-medium text-slate-900">Creeps by role</h3>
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
} from '@fortawesome/free-solid-svg-icons';
import EmptyChart from './EmptyChart.vue';
import Gauge from './Gauge.vue';
import StatusPill from './StatusPill.vue';
import { base, idOf, PALETTE, stableOptions } from '../lib/apex.js';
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

// Remote and scouted rooms only: an owned room's figures are in its summary,
// gauges and charts.
const facts = computed(() => {
  const r = props.room;
  if (!r || r.owned) return [];
  return [
    { label: 'Our creeps', value: fmtInt(r.creeps || 0), sub: r.creepsByRole ? Object.entries(r.creepsByRole).map(([k, v]) => `${v} ${k}`).join(', ') : '' },
    { label: 'Hostiles', value: fmtInt(r.hostiles || 0), sub: r.hostileOffence ? `${r.hostileOffence} offence` : 'none attacking' },
    { label: 'Room CPU', value: r.cpuTotal ? r.cpuTotal.toFixed(2) : '—', sub: 'creeps working here' },
  ];
});

// Shown only when low: the timer as a share of full under half, towers under 500 each.
const downgradeLow = computed(() => {
  const r = props.room;
  const full = r && CONTROLLER_DOWNGRADE[r.rcl];
  if (!full || !r.ticksToDowngrade) return null;
  const pct = Math.round((r.ticksToDowngrade / full) * 100);
  return pct < 50 ? pct : null;
});
const towersAvg = computed(() => (props.room?.towerCount > 0 ? props.room.towerEnergy / props.room.towerCount : null));

// ── trends ──────────────────────────────────────────────────────────────────
// lib.economy: storage plus the terminal above its 5K market reserve.
const TERMINAL_RESERVE = 5000;
// lib.budget BANK_TARGET (ECO-30): the default; the bankTarget setting moves it
// (50K since 2026-12-18), and the room reports the one it plans to.
const BANK_TARGET = 10000;
const bankTarget = computed(() => Number(props.room?.budget?.target) || BANK_TARGET);
const usableOf = (p) => (Number(p.storage_energy ?? p.storageEnergy) || 0)
  + Math.max(0, (Number(p.terminal_energy ?? p.terminalEnergy) || 0) - TERMINAL_RESERVE);
const at = (key) => props.series.map((p) => [p.ts, Number(p[key]) || 0]);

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
  const opts = (key, color, extra = {}) => base({
    // Too small for vertical event labels: the lines stay, the tooltip names them.
    eventLabels: false,
    chart: { group: 'room-time', id: `room-${key}` },
    colors: [color],
    stroke: { width: 2 },
    // A gradient fill also paints a line's stroke (fading it to nothing): only
    // the stock chart (usable energy) is an area; the rates are plain lines.
    fill: key === 'usable' ? { type: 'gradient', gradient: { opacityFrom: 0.14, opacityTo: 0 } } : { type: 'solid', opacity: 1 },
    xaxis: { ...x, labels: { datetimeUTC: false, style: { fontSize: '10px' } } },
    legend: { show: false },
    ...extra,
  });
  const line = (y, text, color) => ({ y, borderColor: color, strokeDashArray: 4,
    label: { text, position: 'left', textAnchor: 'start', offsetX: 6, borderColor: 'transparent', style: { color, background: 'transparent', fontWeight: 500, fontSize: '10px' } } });
  const out = [];
  if (r.owned) {
    out.push({
      key: 'usable', type: 'area', label: 'Usable energy', note: 'storage + terminal over its 5K reserve; red where the room was in deficit',
      series: [{ name: 'Usable', data: s.map((p) => [p.ts, Math.round(usableOf(p))]) }],
      options: opts('usable', PALETTE.indigo, {
        // Up to at least 1.5× the bank target, so the target is always in view.
        yaxis: { min: 0, max: Math.max(bankTarget.value * 1.5, ...s.map((p) => usableOf(p))), tickAmount: 3,
          labels: { minWidth: 34, formatter: (v) => fmtCompact(v) } },
        annotations: { xaxis: deficitBands.value, yaxis: [line(bankTarget.value, `bank target ${fmtCompact(bankTarget.value)}`, PALETTE.slate)] },
        tooltip: { y: { formatter: (v) => fmtInt(v) } },
      }),
    });
    out.push({
      key: 'upgrade', label: 'Upgrade per tick', note: r.rcl >= 8 ? 'an RCL8 controller takes at most 15' : 'controller progress per tick',
      series: [{ name: 'Upgrade', data: at('upgrade_per_tick').map(([t, v]) => [t, +v.toFixed(1)]) }],
      options: opts('upgrade', PALETTE.indigo, {
        yaxis: { min: 0, ...(r.rcl >= 8 ? { max: 16 } : {}), tickAmount: 4, labels: { minWidth: 34, formatter: (v) => v.toFixed(0) } },
        annotations: r.rcl >= 8 ? { yaxis: [line(15, 'cap 15', PALETTE.slate)] } : {},
        tooltip: { y: { formatter: (v) => `${v}/tick` } },
      }),
    });
  }
  out.push({
    key: 'fill', label: 'Spawn energy', note: 'extensions and spawns filled',
    series: [{ name: 'Filled', data: s.map((p) => [p.ts, p.energy_cap ? +((p.energy / p.energy_cap) * 100).toFixed(0) : 0]) }],
    options: opts('fill', PALETTE.indigo, {
      yaxis: { min: 0, max: 100, tickAmount: 2, labels: { minWidth: 34, formatter: (v) => `${Math.round(v)}%` } },
      tooltip: { y: { formatter: (v) => `${v}%` } },
    }),
  });
  out.push({
    key: 'cpu', label: 'Room CPU', note: 'creeps, spawns, towers and labs here',
    series: [{ name: 'CPU', data: at('room_cpu').map(([t, v]) => [t, +v.toFixed(2)]) }],
    options: opts('cpu', PALETTE.indigo, {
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
    label: 'Usable energy', value: usable, max: bankTarget.value * 3, display: fmtCompact(usable), markers: [{ at: bankTarget.value, label: `bank target ${fmtCompact(bankTarget.value)}` }],
    caption: r.policy === 'deficit' ? 'in deficit (emergency)'
      : `${usable < bankTarget.value ? 'refilling to' : 'over'} the ${fmtCompact(bankTarget.value)} target${r.budget ? ` · ${Number(r.budget.allowance).toFixed(1)}/t allowed` : ''}`,
    status: r.policy === 'deficit' ? 'critical' : usable < bankTarget.value ? 'warning' : 'good',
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
  dataLabels: { enabled: true, style: { fontSize: '11px', fontWeight: 500 } },
  grid: { yaxis: { lines: { show: false } } },
  legend: { show: false },
}));
</script>
