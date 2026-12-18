<template>
  <!-- Each role's CPU split into what the code can cut and what it cannot:
       intents cost 0.2 each, whatever the code; logic is ours. -->
  <Panel title="Intents and logic by role" :icon="faCodeBranch" :subtitle="subtitle">
    <template #info>
      CPU a tick for each creep role (bot lib.profile), in three parts. <b>Intents</b>: each action that changes
      the world (move, harvest, transfer, upgrade, ...) costs 0.2 CPU, so this part only falls with fewer
      actions. <b>Shared</b>: room work done once and shared by the role's creeps. <b>Logic</b>: the rest, the
      bot's own decision-making, which is what code changes can cut. A role with a high logic share per run is
      where to look for savings.
    </template>

    <p v-if="!rows.length" class="py-6 text-center text-[13px] text-slate-400">No role accounting in this frame yet.</p>
    <template v-else>
      <div class="space-y-2">
        <div v-for="r in rows" :key="r.role" class="grid grid-cols-[8.5rem_1fr_4.5rem] items-center gap-3">
          <div class="flex min-w-0 items-center gap-1.5">
            <font-awesome-icon :icon="r.icon" class="w-3.5 text-xs text-slate-400" />
            <span class="truncate text-[13px] font-medium text-slate-900">{{ r.label }}</span>
            <span class="text-[11px] tabular-nums text-slate-400">{{ r.runs.toFixed(0) }}</span>
          </div>
          <div class="flex h-2.5 gap-px overflow-hidden rounded-full bg-slate-100" :style="{ width: `${Math.max(2, (r.cpu / max) * 100)}%` }">
            <div v-for="p in r.parts" :key="p.key" :class="p.cls" :style="{ width: `${p.share * 100}%` }" :title="`${p.label}: ${p.value.toFixed(2)} CPU a tick (${Math.round(p.share * 100)}%)`"></div>
          </div>
          <div class="text-right text-[13px] font-medium tabular-nums text-slate-900" :title="`logic ${(r.logicPerRun * 1000).toFixed(0)} mCPU a run`">{{ r.cpu.toFixed(2) }}</div>
        </div>
      </div>
      <ul class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        <li v-for="p in PARTS" :key="p.key" class="flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-sm" :class="p.cls"></span>{{ p.label }} <span class="tabular-nums text-slate-400">{{ totals[p.key].toFixed(2) }}</span>
        </li>
        <li class="text-slate-400">· number beside a role: creeps run a tick</li>
      </ul>
    </template>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faCodeBranch } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import { roleInfo } from '../lib/roles.js';

const props = defineProps({ profile: { type: Object, default: null } });

const INTENT_CPU = 0.2;
// What code can cut (logic) is the accent; what it cannot is grey.
const PARTS = [
  { key: 'intents', label: 'Intents (0.2 each)', cls: 'bg-slate-400' },
  { key: 'shared', label: 'Shared room work', cls: 'bg-slate-300' },
  { key: 'logic', label: 'Logic (the code)', cls: 'bg-indigo-500' },
];

const rows = computed(() => (props.profile?.accounting || []).filter((a) => a.cpu > 0.01).map((a) => {
  const v = { intents: a.intents * INTENT_CPU, shared: Math.max(0, a.shared), logic: Math.max(0, a.logic) };
  const sum = v.intents + v.shared + v.logic || 1;
  const info = roleInfo(a.role);
  return {
    role: a.role, label: info.label, icon: info.icon, runs: a.runs, cpu: a.cpu, logicPerRun: a.logicPerRun, v,
    parts: PARTS.map((p) => ({ ...p, value: v[p.key], share: v[p.key] / sum })).filter((p) => p.value > 0),
  };
}).sort((a, b) => b.cpu - a.cpu));
const max = computed(() => Math.max(0.01, ...rows.value.map((r) => r.cpu)));
const totals = computed(() => Object.fromEntries(PARTS.map((p) => [p.key, rows.value.reduce((s, r) => s + r.v[p.key], 0)])));
const subtitle = computed(() => {
  if (!rows.value.length) return '';
  const t = totals.value;
  const all = t.intents + t.shared + t.logic;
  return all ? `${all.toFixed(1)} CPU a tick on creeps: ${Math.round((t.intents / all) * 100)}% intents, ${Math.round((t.logic / all) * 100)}% logic` : '';
});
</script>
