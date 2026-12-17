<template>
  <!-- The rooms worth a look, by question, so the graphs below are optional:
       whose bank falls or grows most, who upgrades least, who costs most CPU,
       who levels next. -->
  <section class="card px-5 py-4">
    <header class="flex items-baseline gap-2">
      <font-awesome-icon :icon="faListOl" class="text-sm text-indigo-500" />
      <h2 class="text-[15px] font-bold text-slate-900">Highlights</h2>
      <span class="text-xs text-slate-500">the top rooms for each question over {{ rangeLabel }}; select one for its detail</span>
    </header>
    <div class="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-5">
      <div v-for="g in groups" :key="g.key">
        <h3 class="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          <font-awesome-icon :icon="g.icon" class="text-[10px]" :class="g.fg" />{{ g.label }}
        </h3>
        <p v-if="!g.items.length" class="mt-1.5 text-xs text-slate-400">{{ g.empty }}</p>
        <ol v-else class="mt-1.5 flex flex-col gap-1">
          <li v-for="it in g.items" :key="it.name">
            <button type="button" class="group flex w-full items-baseline gap-2 rounded-md px-1.5 py-1 text-left hover:bg-slate-50" @click="$emit('open', it.name)">
              <span class="text-sm font-bold text-slate-900 group-hover:text-indigo-600">{{ it.name }}</span>
              <span class="ml-auto text-sm font-extrabold tabular-nums" :class="g.fg">{{ it.value }}</span>
            </button>
            <p class="px-1.5 text-[11px] text-slate-500">{{ it.note }}</p>
          </li>
        </ol>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { faListOl, faArrowTrendDown, faArrowTrendUp, faGaugeSimple, faMicrochip, faStairs } from '@fortawesome/free-solid-svg-icons';
import { fmtCompact, fmtSigned, fmtDuration } from '../lib/format.js';
import { storedEnergy, progressEta, upgradeStats } from '../lib/derive.js';

const props = defineProps({
  rooms: { type: Array, default: () => [] },
  roomSeries: { type: Object, default: () => ({}) },
  rangeLabel: { type: String, default: 'the range' },
});
defineEmits(['open']);

const TOP = 3;
const owned = computed(() => props.rooms.filter((r) => r.owned));

function bankDelta(name) {
  const s = props.roomSeries[name];
  if (!s || s.length < 2) return null;
  const v = (p) => (p.storage_energy || 0) + (p.terminal_energy || 0);
  return v(s.at(-1)) - v(s[0]);
}

const groups = computed(() => {
  const withDelta = owned.value.map((r) => ({ r, d: bankDelta(r.name) })).filter((x) => x.d !== null);
  const falling = withDelta.filter((x) => x.d < 0).sort((a, b) => a.d - b.d).slice(0, TOP);
  const rising = withDelta.filter((x) => x.d > 0).sort((a, b) => b.d - a.d).slice(0, TOP);
  const rate = (r) => upgradeStats(r, props.roomSeries[r.name]);
  const rcl8 = owned.value.filter((r) => r.rcl >= 8).map((r) => ({ r, u: rate(r) }))
    .filter((x) => x.u.recent < 14).sort((a, b) => a.u.recent - b.u.recent).slice(0, TOP);
  const cpu = [...owned.value].sort((a, b) => (b.cpuTotal || 0) - (a.cpuTotal || 0)).slice(0, TOP);
  const next = owned.value.filter((r) => r.rcl < 8)
    .map((r) => ({ r, e: progressEta(props.roomSeries[r.name], { progress: 'controller_progress', total: 'controller_progress_total', level: 'rcl' }) }))
    .filter((x) => x.e?.msLeft).sort((a, b) => a.e.msLeft - b.e.msLeft).slice(0, TOP);
  const share = (r) => (r.controllerProgressTotal ? Math.round((r.controllerProgress / r.controllerProgressTotal) * 100) : 0);
  return [
    {
      key: 'falling', label: 'Bank falling', icon: faArrowTrendDown, fg: 'text-rose-600', empty: 'No bank falling.',
      items: falling.map(({ r, d }) => ({ name: r.name, value: fmtSigned(d), note: `${fmtCompact(storedEnergy(r))} now${r.policy && r.policy !== 'normal' ? ` · ${r.policy}` : ''}` })),
    },
    {
      key: 'rising', label: 'Bank growing', icon: faArrowTrendUp, fg: 'text-emerald-600', empty: 'No bank growing.',
      items: rising.map(({ r, d }) => ({ name: r.name, value: fmtSigned(d), note: `${fmtCompact(storedEnergy(r))} now` })),
    },
    {
      key: 'upgrade', label: 'Upgrading least', icon: faGaugeSimple, fg: 'text-amber-600', empty: 'Every RCL8 room at the 15 cap.',
      items: rcl8.map(({ r, u }) => ({
        name: r.name, value: `${u.recent.toFixed(0)}/15`,
        note: [r.budget ? `budget allows ${r.budget.allowance.toFixed(1)}` : null, u.gapShare >= 0.15 ? `stopped ${Math.round(u.gapShare * 100)}% of the range` : null].filter(Boolean).join(', ') || 'RCL8',
      })),
    },
    {
      key: 'cpu', label: 'Most CPU', icon: faMicrochip, fg: 'text-slate-900', empty: 'No room CPU reported.',
      items: cpu.map((r) => ({ name: r.name, value: (r.cpuTotal || 0).toFixed(2), note: `${r.creeps} creeps · RCL${r.rcl}` })),
    },
    {
      key: 'next', label: 'Levels next', icon: faStairs, fg: 'text-indigo-600', empty: 'Every room at RCL8, or no rate yet.',
      items: next.map(({ r, e }) => ({ name: r.name, value: fmtDuration(e.msLeft), note: `to RCL ${r.rcl + 1}, ${share(r)}% there` })),
    },
  ];
});
</script>
