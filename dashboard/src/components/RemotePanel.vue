<template>
  <!-- No operation running: one status line (what is paused and why none can
       start) instead of a table of paused rows. -->
  <section v-if="rows.length && !activeCount" class="card px-5 py-3">
    <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h2 class="text-[14px] font-medium text-slate-900">Remote mining</h2>
      <p class="text-[13px] text-slate-500">{{ subtitle }}</p>
    </div>
    <ul class="mt-1 text-[12px] text-slate-500">
      <li v-for="r in rows" :key="r.name">
        <span class="font-mono text-slate-700">{{ r.name }}</span> → <span class="font-mono">{{ r.home }}</span>: paused<span v-if="r.pausedFor">, {{ r.pausedFor.toLocaleString('en') }} ticks left</span><span v-if="r.strikes"> · {{ r.strikes }} failed in a row</span><span v-if="r.epc !== null && r.epc !== undefined"> · last {{ r.epc }} net energy/CPU</span>
      </li>
    </ul>
  </section>
  <Panel v-else-if="rows.length" title="Remote mining" :icon="faRoute" :subtitle="subtitle">
    <template #info>
      Energy brought home from unowned neighbouring rooms, per operation. Each one is judged on
      <b>net energy per CPU</b> (delivered minus what its creeps cost to spawn, over the CPU its creeps used)
      after a setup window, and paused below {{ MIN_EPC }}. A home miner returns about 90. Each failed window in a
      row doubles the pause (30K, 60K, 120K, 240K ticks). New operations start only while the bot's CPU average is
      under {{ gates.remoteAdd || 17.5 }}, and remote creeps spawn under {{ gates.remoteSpawn || 18 }} (the CPU target
      since 2026-12-14); both rise by 1 while the bucket is full, when CPU under the limit would otherwise be thrown away.
    </template>
    <div class="overflow-x-auto">
      <table class="w-full text-[13px]">
        <thead class="text-left text-[12px] text-slate-500">
          <tr>
            <th class="py-1.5 pr-3 font-normal">Room</th>
            <th class="py-1.5 pr-3 font-normal">State</th>
            <th class="py-1.5 pr-3 text-right font-normal">Energy/tick</th>
            <th class="py-1.5 pr-3 text-right font-normal">CPU/tick</th>
            <th class="py-1.5 pr-3 text-right font-normal">Net energy/CPU</th>
            <th class="py-1.5 text-right font-normal">Trip</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.name" class="border-t border-slate-200">
            <td class="whitespace-nowrap py-2 pr-3">
              <span class="font-mono text-[12.5px] font-medium text-slate-900">{{ r.name }}</span>
              <span class="font-mono text-[12px] text-slate-400"> → {{ r.home }}</span>
              <span v-if="r.reserved" class="ml-1.5 rounded-md border border-slate-200 px-1.5 py-px text-[11px] text-slate-500">reserved</span>
            </td>
            <td class="py-2 pr-3">
              <span class="rounded-md px-1.5 py-0.5 text-[11px] font-medium" :class="STATE[r.state]">{{ r.state }}</span>
              <span v-if="r.state === 'paused' && r.pausedFor" class="ml-1.5 text-xs text-slate-500">
                {{ r.pausedFor.toLocaleString('en') }} ticks left<span v-if="r.strikes"> · {{ r.strikes }} failed in a row</span>
              </span>
            </td>
            <td class="py-2 pr-3 text-right tabular-nums">{{ r.rate.toFixed(1) }}</td>
            <td class="py-2 pr-3 text-right tabular-nums">{{ r.cpuRate.toFixed(2) }}</td>
            <td class="py-2 pr-3 text-right tabular-nums" :class="r.epc !== null && r.epc < MIN_EPC ? 'text-rose-600' : 'text-slate-900'">
              {{ r.epc === null ? '—' : r.epc }}
            </td>
            <td class="whitespace-nowrap py-2 text-right tabular-nums text-slate-500">{{ r.trip }} t</td>
          </tr>
        </tbody>
      </table>
    </div>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faRoute } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';

const props = defineProps({
  remote: { type: Object, default: () => ({}) },
  cpu: { type: Object, default: null },
});
const gates = computed(() => props.cpu?.gates || {});

const MIN_EPC = 30;
const STATE = {
  setup: 'bg-sky-50 text-sky-700',
  running: 'bg-emerald-50 text-emerald-700',
  paused: 'bg-slate-100 text-slate-500',
};

const rows = computed(() => Object.entries(props.remote || {}).map(([name, o]) => {
  const window = Math.max(1, o.window || 0);
  return {
    name,
    home: o.home,
    state: !o.active ? 'paused' : (o.judged ? 'running' : 'setup'),
    rate: (o.energy || 0) / window,
    cpuRate: (o.cpu || 0) / window,
    epc: o.epc,
    trip: o.trip,
    reserved: o.reserved,
    pausedFor: o.pausedFor || 0,
    strikes: o.strikes || 0,
  };
}));

const activeCount = computed(() => rows.value.filter((r) => r.state !== 'paused').length);

const subtitle = computed(() => {
  const running = rows.value.filter((r) => r.state !== 'paused');
  const e = running.reduce((s, r) => s + r.rate, 0);
  const c = running.reduce((s, r) => s + r.cpuRate, 0);
  const avg = props.cpu?.avg;
  const gate = gates.value.remoteAddNow ?? gates.value.remoteAdd;
  const cpu = Number.isFinite(avg) && gate
    ? (avg < gate ? ` · CPU ${avg.toFixed(1)}: room for a new operation` : ` · CPU ${avg.toFixed(1)}: none can start (under ${gate})`)
    : '';
  return `${running.length} active · ${e.toFixed(1)} energy/tick for ${c.toFixed(2)} CPU${cpu}`;
});
</script>
