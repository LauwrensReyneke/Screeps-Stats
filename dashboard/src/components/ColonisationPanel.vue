<template>
  <Panel v-if="x" title="Colonisation" :icon="faFlag" :subtitle="subtitle">
    <template #info>
      The next room is chosen, scouted and layout-checked before GCL allows it; its claimer leaves when the next GCL
      level is {{ x.claimLead }} ticks away, waits at the controller and claims on the tick. A young colony (a spawn of
      its own, no terminal yet) is sent couriers from the nearest room with 20K+ to spare, within three rooms, until
      the terminal network can feed it. Milestones are the first tick each was reached.
    </template>
    <dl class="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-4">
      <div v-for="f in facts" :key="f.label" class="bg-white px-3 py-2.5">
        <dt class="text-[12px] text-slate-500">{{ f.label }}</dt>
        <dd class="mt-0.5 text-[15px] font-semibold tracking-tight text-slate-900">{{ f.value }}</dd>
        <dd class="text-[11px] text-slate-500">{{ f.sub }}</dd>
      </div>
    </dl>
    <div v-if="colonies.length" class="mt-4">
      <div class="text-[12px] text-slate-500">Young colonies</div>
      <ul class="mt-2 space-y-2">
        <li v-for="c in colonies" :key="c.room" class="rounded-lg border border-slate-200 px-3 py-2.5">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <span class="font-mono text-[12.5px] font-medium text-slate-900">{{ c.room }} · RCL {{ c.rcl }}</span>
            <span class="text-xs text-slate-500">
              {{ c.couriers }} courier{{ c.couriers === 1 ? '' : 's' }}<span v-if="c.sponsor"> from {{ c.sponsor }}</span>
            </span>
          </div>
          <Meter class="mt-1.5" :value="(c.progress || 0) * 100" :max="100" status="neutral" :label="`${c.room} RCL progress`" />
          <p class="mt-1 text-[11px] text-slate-500">{{ c.milestones }}</p>
        </li>
      </ul>
    </div>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faFlag } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import Meter from './Meter.vue';
import { fmtDuration } from '../lib/format.js';

const props = defineProps({
  expansion: { type: Object, default: null },
  tick: { type: Number, default: 0 },
  tickMs: { type: Number, default: null },
});

const x = computed(() => props.expansion);
const ago = (t) => (t && props.tick ? `${Math.max(0, props.tick - t).toLocaleString('en')} ticks ago` : '—');
const inTicks = (n) => (n === null || n === undefined ? '—'
  : props.tickMs ? `${n.toLocaleString('en')} ticks · ${fmtDuration(n * props.tickMs)}` : `${n.toLocaleString('en')} ticks`);

const facts = computed(() => {
  const e = x.value;
  if (!e) return [];
  const eta = e.gclEtaTicks;
  return [
    { label: 'Next room', value: e.target || '—', sub: e.freeSlots > 0 ? `${e.freeSlots} GCL slot free` : 'chosen ahead of GCL' },
    { label: 'Next GCL', value: eta === null ? '—' : inTicks(eta).split(' · ')[0], sub: eta !== null && props.tickMs ? fmtDuration(eta * props.tickMs) : 'at the measured rate' },
    { label: 'Claimer', value: e.claimers > 0 ? 'on its way' : eta !== null && eta <= e.claimLead ? 'due' : 'not yet', sub: `leaves ${e.claimLead} ticks ahead` },
    { label: 'Young colonies', value: String(colonies.value.length), sub: 'no terminal yet' },
  ];
});

const colonies = computed(() => (x.value?.colonies || [])
  .filter((c) => !c.terminal)
  .map((c) => {
    const steps = [];
    if (c.spawn) steps.push(`spawn ${ago(c.spawn)}`);
    const levels = Object.keys(c.rclAt || {}).map(Number).sort((a, b) => a - b);
    if (levels.length) steps.push(`RCL${levels.at(-1)} ${ago(c.rclAt[levels.at(-1)])}`);
    steps.push(c.storage ? `storage ${ago(c.storage)}` : 'no storage yet');
    return { ...c, milestones: steps.join(' · ') };
  }));

const subtitle = computed(() => {
  const e = x.value;
  if (!e) return '';
  return e.target ? `Next: ${e.target}` : 'No target chosen yet';
});
</script>
