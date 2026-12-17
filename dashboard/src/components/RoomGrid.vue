<template>
  <!-- Every owned room as a tile, worst first: its state, why, its bank and
       its controller. A tile opens the room's drawer. -->
  <section class="card px-5 py-4">
    <header class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <font-awesome-icon :icon="faTableCells" class="text-sm text-indigo-500" />
      <h2 class="text-[15px] font-bold text-slate-900">Rooms</h2>
      <span class="flex items-center gap-2 text-xs font-bold">
        <span v-if="tally.critical" class="text-rose-600">{{ tally.critical }} act</span>
        <span v-if="tally.warning" class="text-amber-600">{{ tally.warning }} watch</span>
        <span class="text-emerald-600">{{ tally.good }} OK</span>
      </span>
      <button type="button" class="ml-auto text-xs font-bold text-indigo-600 hover:text-indigo-800" @click="$emit('all')">
        Table<span v-if="remoteCount"> + {{ remoteCount }} remote</span> <font-awesome-icon :icon="faArrowRight" class="text-[9px]" />
      </button>
    </header>

    <!-- The key to the creep icons: only the roles present. -->
    <p v-if="roleKey.length" class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
      <span v-for="r in roleKey" :key="r.key" class="inline-flex items-center gap-1"><font-awesome-icon :icon="r.icon" class="text-[10px] text-slate-400" />{{ r.label }}</span>
      <span class="inline-flex items-center gap-1"><span class="rounded bg-rose-100 px-1 text-[10px] font-bold text-rose-700">0</span>a role the room needs is missing</span>
    </p>

    <p v-if="!tiles.length" class="py-8 text-center text-sm text-slate-400">No owned rooms.</p>

    <ul v-else class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      <li v-for="t in tiles" :key="t.room.name">
        <button
          type="button"
          class="group relative flex h-full w-full flex-col overflow-hidden rounded-xl border bg-white py-2 pl-3.5 pr-2.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
          :class="STATE[t.level].border"
          :title="t.reasons.map((r) => r.text).join(' · ') || 'healthy'"
          @click="$emit('open', t.room.name)"
        >
          <span class="absolute inset-y-0 left-0 w-1" :class="STATE[t.level].bar"></span>

          <span class="flex items-center gap-1.5">
            <span class="text-sm font-extrabold text-slate-900">{{ t.room.name }}</span>
            <span class="rounded bg-slate-100 px-1 text-[10px] font-extrabold tabular-nums text-slate-600" :title="`controller level ${t.room.rcl}`">RCL{{ t.room.rcl }}</span>
            <font-awesome-icon v-if="t.room.gclFocus" :icon="faArrowUpRightDots" class="text-[10px] text-violet-500" title="GCL focus" />
            <font-awesome-icon v-if="t.rebuilding" :icon="faRulerCombined" class="text-[10px] text-sky-500" title="rebuilding onto its modular plan" />
            <font-awesome-icon :icon="STATE[t.level].icon" class="ml-auto text-xs" :class="STATE[t.level].fg" :title="STATE[t.level].word" />
          </span>

          <span class="mt-1 flex items-baseline gap-1.5 text-xs">
            <span class="font-bold tabular-nums text-slate-800">{{ fmtCompact(t.stored) }}</span>
            <span class="text-slate-400">stored</span>
            <span v-if="t.delta !== null" class="ml-auto font-bold tabular-nums" :class="t.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'">{{ fmtSigned(t.delta) }}</span>
          </span>
          <!-- The bank over the range: which way the room is heading. -->
          <svg v-if="t.spark" viewBox="0 0 100 16" preserveAspectRatio="none" class="mt-1 h-4 w-full overflow-visible" aria-hidden="true">
            <polyline :points="t.spark" fill="none" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"
              :class="t.delta !== null && t.delta < 0 ? 'stroke-rose-400' : 'stroke-emerald-500'" />
          </svg>

          <!-- RCL8: upgrade rate against the 15 cap. Below: progress to the next level. -->
          <span class="mt-1.5 block">
            <Meter :value="t.ctl.value" :max="t.ctl.max" :status="t.ctl.status" :label="t.ctl.label" thin />
          </span>
          <span class="mt-0.5 flex justify-between text-[11px] text-slate-500">
            <span>{{ t.ctl.label }}</span>
            <span class="tabular-nums">{{ t.ctl.display }}</span>
          </span>

          <!-- Its creeps: how many, and of what role (hover an icon for its name). -->
          <span class="mt-1.5 flex flex-wrap items-center gap-1" :aria-label="`${t.room.creeps} creeps: ${t.roles.map((c) => c.label).join(', ')}`">
            <span class="mr-0.5 text-[11px] font-bold tabular-nums text-slate-600">{{ t.room.creeps }} <span class="font-semibold text-slate-400">creeps</span></span>
            <span
              v-for="c in t.roles" :key="c.key"
              class="inline-flex items-center gap-0.5 rounded px-1 py-px text-[10px] font-bold tabular-nums"
              :class="c.missing ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'"
              :title="`${c.label} (${c.about})`"
            ><font-awesome-icon :icon="c.icon" class="text-[9px]" />{{ c.n }}</span>
          </span>

          <span v-if="flags[t.room.name]" class="mt-1 flex items-center gap-1 truncate text-[11px] font-bold" :class="flags[t.room.name].bad ? 'text-rose-600' : 'text-emerald-600'" :title="flags[t.room.name].text">
            <font-awesome-icon :icon="faWaveSquare" class="text-[9px]" />{{ flags[t.room.name].short }}
          </span>
          <span v-if="t.reasons.length" class="mt-1 truncate text-[11px] font-semibold" :class="STATE[t.level].fg">{{ t.reasons[0].text }}<span v-if="t.reasons.length > 1"> +{{ t.reasons.length - 1 }}</span></span>
        </button>
      </li>
    </ul>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import {
  faTableCells, faArrowRight, faArrowUpRightDots, faRulerCombined, faCircleCheck, faTriangleExclamation, faCircleExclamation, faWaveSquare,
} from '@fortawesome/free-solid-svg-icons';
import Meter from './Meter.vue';
import { fmtCompact, fmtSigned } from '../lib/format.js';
import { storedEnergy, upgradeStats } from '../lib/derive.js';
import { roomHealth, LEVEL_RANK } from '../lib/health.js';
import { roleChips, roleInfo } from '../lib/roles.js';

const props = defineProps({
  rooms: { type: Array, default: () => [] },
  roomSeries: { type: Object, default: () => ({}) },
  // Unusual movements by room: { W1N1: { text, short, bad } }
  flags: { type: Object, default: () => ({}) },
});
defineEmits(['open', 'all']);

const RCL8_CAP = 15;

const STATE = {
  good: { bar: 'bg-emerald-500/70', border: 'border-slate-200', fg: 'text-emerald-500', icon: faCircleCheck, word: 'OK' },
  warning: { bar: 'bg-amber-500', border: 'border-amber-200', fg: 'text-amber-600', icon: faTriangleExclamation, word: 'Watch' },
  critical: { bar: 'bg-rose-500', border: 'border-rose-300', fg: 'text-rose-600', icon: faCircleExclamation, word: 'Act' },
};

function storedDelta(name) {
  const s = props.roomSeries[name];
  if (!s || s.length < 2) return null;
  const v = (p) => (p.storage_energy || 0) + (p.terminal_energy || 0);
  return v(s.at(-1)) - v(s[0]);
}

// Stored energy over the range as polyline points in a 100 × 16 box,
// scaled to the room's own low and high.
function spark(name) {
  const s = props.roomSeries[name];
  if (!s || s.length < 3) return null;
  const v = s.map((p) => (p.storage_energy || 0) + (p.terminal_energy || 0));
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  const span = hi - lo || 1;
  return v.map((x, i) => `${((i / (v.length - 1)) * 100).toFixed(1)},${(15 - ((x - lo) / span) * 14).toFixed(1)}`).join(' ');
}

function controller(r) {
  if (r.rcl >= 8) {
    // The rate it holds over the last few points: one frame reads 0 whenever
    // an upgrader is being replaced.
    const rate = upgradeStats(r, props.roomSeries[r.name]).recent;
    return {
      label: 'upgrade', value: rate, max: RCL8_CAP, display: `${rate.toFixed(rate % 1 ? 1 : 0)} / ${RCL8_CAP}`,
      // Under the cap is what "What limits GCL" counts against energy.
      status: rate >= RCL8_CAP - 1 ? 'good' : 'warning',
    };
  }
  const pct = r.controllerProgressTotal ? Math.min(1, r.controllerProgress / r.controllerProgressTotal) : 0;
  return { label: `to RCL ${r.rcl + 1}`, value: pct, max: 1, display: `${Math.round(pct * 100)}%`, status: 'neutral' };
}

const owned = computed(() => props.rooms.filter((r) => r.owned));
const remoteCount = computed(() => props.rooms.length - owned.value.length);

const tiles = computed(() => owned.value
  .map((room) => {
    const h = roomHealth(room);
    const stage = room.layout?.stage;
    return {
      room,
      level: h.level,
      reasons: h.reasons,
      stored: storedEnergy(room),
      delta: storedDelta(room.name),
      spark: spark(room.name),
      roles: roleChips(room),
      ctl: controller(room),
      rebuilding: ['staging', 'deconstructing', 'rebuilding'].includes(stage),
    };
  })
  .sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level]
    || b.reasons.length - a.reasons.length
    || a.room.name.localeCompare(b.room.name)));

const roleKey = computed(() => {
  const keys = [];
  for (const t of tiles.value) for (const c of t.roles) if (!keys.includes(c.key)) keys.push(c.key);
  return keys.map((k) => ({ key: k, icon: roleInfo(k).icon, label: roleInfo(k).label }));
});

const tally = computed(() => tiles.value.reduce((c, t) => { c[t.level] = (c[t.level] || 0) + 1; return c; }, { good: 0 }));
</script>
