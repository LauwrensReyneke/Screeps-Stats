<template>
  <!-- Systems at a glance, by question, so the charts below are optional:
       where the CPU goes now, which roles cost most, where code changes would
       save most, what grew over the range, and the costliest rooms. -->
  <section class="card">
    <header class="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-slate-200 px-5 py-3">
      <h2 class="text-[14px] font-medium text-slate-900">Overview</h2>
      <span class="text-[12px] text-slate-500">where the CPU goes, and where to look to save it; select a group for its detail</span>
    </header>
    <div class="grid grid-cols-1 divide-slate-200 sm:grid-cols-2 sm:divide-x xl:grid-cols-5">
      <div v-for="g in groups" :key="g.key" class="min-w-0 px-3 py-3">
        <button type="button" class="group flex items-center gap-1.5 px-1.5 text-[12px] text-slate-500 hover:text-slate-900" @click="g.to ? $emit('section', g.to) : null">
          <font-awesome-icon :icon="g.icon" class="text-[10px] text-slate-400" />{{ g.label }}<font-awesome-icon v-if="g.to" :icon="faArrowRight" class="text-[8px] opacity-0 transition-opacity group-hover:opacity-100" />
        </button>
        <p v-if="!g.items.length" class="mt-1.5 px-1.5 text-[12px] text-slate-400">{{ g.empty }}</p>
        <ol v-else class="mt-1.5 flex flex-col gap-1">
          <li v-for="it in g.items" :key="it.name">
            <component
              :is="it.room ? 'button' : 'div'" type="button"
              class="flex w-full items-baseline gap-2 rounded-md px-1.5 py-1 text-left" :class="it.room ? 'group hover:bg-slate-50' : ''"
              @click="it.room ? $emit('open', it.room) : null"
            >
              <span class="truncate text-[13px] font-medium text-slate-900" :class="it.room ? 'font-mono text-[12.5px]' : ''">{{ it.name }}</span>
              <span class="ml-auto shrink-0 text-[13px] font-medium" :class="g.fg">{{ it.value }}</span>
            </component>
            <p class="px-1.5 text-[11px] text-slate-500">{{ it.note }}</p>
          </li>
        </ol>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { faListOl, faLayerGroup, faUsers, faCode, faArrowTrendUp, faHouse, faArrowRight } from '@fortawesome/free-solid-svg-icons';
import { roleInfo } from '../lib/roles.js';

const props = defineProps({
  data: { type: Object, default: null },
  history: { type: Array, default: () => [] },
  rangeLabel: { type: String, default: 'the range' },
});
defineEmits(['open', 'section']);

const TOP = 3;
const cpu = (v) => (+v).toFixed(2);

// Phases now: the bot's 100-tick averages, else this frame's.
const phasesNow = computed(() => {
  const avg = props.data?.global?.profile?.phases;
  if (avg && Object.keys(avg).length) return Object.entries(avg).filter(([k]) => k !== 'total').map(([name, v]) => ({ name, v: Number(v) || 0 }));
  return (props.data?.phases || []).filter((p) => p.name !== 'total').map((p) => ({ name: p.name, v: Number(p.duration) || 0 }));
});

// A phase's average over the first and last third of the range.
function thirds(h) {
  const n = Math.floor(h.length / 3);
  if (n < 2) return null;
  const avg = (rows) => {
    const sum = {};
    let k = 0;
    for (const r of rows) {
      if (!r.phases || !Object.keys(r.phases).length) continue;
      k++;
      for (const [name, v] of Object.entries(r.phases)) if (name !== 'total') sum[name] = (sum[name] || 0) + (Number(v) || 0);
    }
    return k ? Object.fromEntries(Object.entries(sum).map(([name, v]) => [name, v / k])) : null;
  };
  const a = avg(h.slice(0, n));
  const b = avg(h.slice(-n));
  return a && b ? { a, b } : null;
}

const groups = computed(() => {
  const total = phasesNow.value.reduce((s, p) => s + p.v, 0) || 1;
  const phases = [...phasesNow.value].sort((a, b) => b.v - a.v).slice(0, TOP);
  const acct = props.data?.global?.profile?.accounting || [];
  const roles = [...acct].sort((a, b) => b.cpu - a.cpu).slice(0, TOP);
  const logic = [...acct].filter((a) => a.logic > 0.05).sort((a, b) => b.logic - a.logic).slice(0, TOP);
  const t = thirds(props.history);
  const grown = t ? Object.keys(t.b).map((name) => ({ name, from: t.a[name] || 0, to: t.b[name] }))
    .filter((x) => x.to - x.from >= 0.1).sort((x, y) => (y.to - y.from) - (x.to - x.from)).slice(0, TOP) : [];
  const rooms = (props.data?.rooms || []).filter((r) => r.owned && r.cpuTotal).sort((a, b) => b.cpuTotal - a.cpuTotal).slice(0, TOP);
  const label = (role) => roleInfo(role).label;
  return [
    {
      key: 'phases', label: 'Costliest phases', icon: faLayerGroup, fg: 'text-slate-900', empty: 'No phases reported.', to: 'sec-cpu',
      items: phases.map((p) => ({ name: p.name, value: cpu(p.v), note: `${Math.round((p.v / total) * 100)}% of the loop` })),
    },
    {
      key: 'roles', label: 'Costliest roles', icon: faUsers, fg: 'text-slate-900', empty: 'No role accounting yet.', to: 'sec-intents',
      items: roles.map((a) => ({ name: label(a.role), value: cpu(a.cpu), note: `${a.runs.toFixed(0)} creeps, ${Math.round(((a.intents * 0.2) / (a.cpu || 1)) * 100)}% intents` })),
    },
    {
      key: 'logic', label: 'Most to gain in code', icon: faCode, fg: 'text-slate-900', empty: 'No role spends much on its own logic.', to: 'sec-intents',
      items: logic.map((a) => ({ name: label(a.role), value: cpu(a.logic), note: `${(a.logicPerRun * 1000).toFixed(0)} mCPU a run of logic, ${Math.round((a.logic / (a.cpu || 1)) * 100)}% of the role` })),
    },
    {
      key: 'grown', label: `Grown over ${props.rangeLabel.replace(/^the last /, '')}`, icon: faArrowTrendUp, fg: 'text-rose-600', empty: 'No phase grew by 0.1 or more.', to: 'sec-cpumap',
      items: grown.map((x) => ({ name: x.name, value: `+${cpu(x.to - x.from)}`, note: `${cpu(x.from)} to ${cpu(x.to)} a tick` })),
    },
    {
      key: 'rooms', label: 'Rooms costing most', icon: faHouse, fg: 'text-slate-900', empty: 'No room CPU reported.',
      items: rooms.map((r) => ({ name: r.name, room: r.name, value: cpu(r.cpuTotal), note: `${r.creeps} creeps · RCL${r.rcl}` })),
    },
  ];
});
</script>
