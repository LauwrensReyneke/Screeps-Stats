<template>
  <Panel title="Layout" :icon="faRulerCombined" :subtitle="subtitle">
    <template #info>
      Every room is planned once as a modular base (a Command Center around a stationary queen; a Fast-Filler with all
      three spawns, 16 extensions and four fillers; a 10-lab cluster beside the terminal; extension flowers; min-cut
      ramparts with towers placed to defend their weakest point) and audited against that plan about every 1,500
      ticks. The pilot chip compares the room's creep CPU before its rebuild with now. The score drops for structures that would have to move, a core
      that would have to move storage, blocked stationary tiles, structures nothing can reach, and ramparts the plan
      doesn't need. A rebuild goes idle → staging (banking energy, with neighbours shipping it) → deconstructing ⇄
      rebuilding (one batch at a time, cheapest first, the hub last) → verified. It never removes the last spawn or
      drops below two towers, and it empties labs, the hub and storage before removing them. Start and pause rooms
      from the console: <code>layout.help()</code>.
    </template>

    <dl class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div v-for="f in facts" :key="f.label" class="rounded-xl bg-slate-50 px-3 py-2">
        <dt class="text-[11px] font-bold uppercase tracking-wide text-slate-400">{{ f.label }}</dt>
        <dd class="mt-0.5 text-base font-extrabold tabular-nums text-slate-900">{{ f.value }}</dd>
        <dd class="text-[11px] text-slate-500">{{ f.sub }}</dd>
      </div>
    </dl>

    <ul class="mt-4 space-y-2">
      <li v-for="r in list" :key="r.name" class="rounded-xl border px-3 py-2"
        :class="r.active ? 'border-indigo-300 bg-indigo-50/40' : 'border-slate-200'">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <span class="text-sm font-bold text-slate-900">
            {{ r.name }} · RCL {{ r.rcl }}
            <span class="ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide" :class="STAGE_CLASS[r.stage] || STAGE_CLASS.idle">
              {{ r.stageLabel }}
            </span>
          </span>
          <span v-if="r.l && r.l.score !== null" class="text-xs text-slate-500 tabular-nums">
            <span class="text-sm font-extrabold text-slate-900">{{ r.l.score }}</span>/100 · {{ word(r.l) }}
          </span>
          <span v-else class="text-xs text-slate-400">{{ r.l && r.l.plan === 'none' ? 'no modular layout fits' : 'planning' }}</span>
        </div>
        <template v-if="r.l && r.l.score !== null">
          <Meter class="mt-1.5" :value="r.l.score" :max="100" :status="status(r.l)" :label="`${r.name} layout score`" thin />
          <p class="mt-1 text-[11px] text-slate-500">{{ r.chips }}</p>
        </template>
        <p v-if="r.l && r.l.note && r.stage !== 'idle'" class="mt-1 text-[11px] text-indigo-700">{{ r.l.note }}</p>
        <p v-if="r.l && r.l.manual" class="mt-1 text-[11px] text-amber-700">Needs a person: {{ r.l.manual }}</p>
        <ul v-if="r.l && r.l.issues.length && r.stage === 'idle'" class="mt-1 space-y-0.5">
          <li v-for="(i, n) in r.l.issues.slice(0, 3)" :key="n" class="text-[11px] text-slate-600">· {{ i }}</li>
        </ul>
      </li>
    </ul>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faRulerCombined } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import Meter from './Meter.vue';

const props = defineProps({
  rooms: { type: Array, default: () => [] },
  layout: { type: Object, default: null },
});

const ACTIVE = { staging: true, deconstructing: true, rebuilding: true };
const STAGE_CLASS = {
  idle: 'bg-slate-100 text-slate-600',
  staging: 'bg-amber-100 text-amber-800',
  deconstructing: 'bg-rose-100 text-rose-700',
  rebuilding: 'bg-indigo-100 text-indigo-700',
  verified: 'bg-emerald-100 text-emerald-700',
};

// State is never colour alone: word() prints the same verdict.
const status = (l) => (l.score >= 95 ? 'good' : l.score >= 70 ? 'warning' : 'critical');
const word = (l) => (l.score >= 95 ? 'on plan' : l.score >= 70 ? 'off plan' : 'far off plan');
const k = (n) => `${Math.round((n || 0) / 1000).toLocaleString('en')}K`;

const owned = computed(() => props.rooms.filter((r) => r.owned));

const list = computed(() => owned.value
  .map((r) => {
    const l = r.layout;
    const stage = l ? l.stage : 'idle';
    const chips = l && l.score !== null ? [
      l.moving ? `${l.moving} to move (${k(l.moveEnergy)} to rebuild)` : 'nothing to move',
      l.blocked ? `${l.blocked} stationary tile${l.blocked === 1 ? '' : 's'} blocked` : null,
      l.isolated ? `${l.isolated} unreachable` : null,
      l.internalRamparts ? `${l.internalRamparts} border ramparts` : null,
      l.recoverEnergy ? `saves ~${l.recoverEnergy} energy/1K ticks` : null,
      l.recoverCpu ? `~${l.recoverCpu} CPU (est.)` : null,
      l.cpuBefore !== null && l.cpuNow !== null ? `pilot: creep CPU ${l.cpuBefore.toFixed(2)} → ${l.cpuNow.toFixed(2)}${l.crewNow ? ` (crew ${l.crewNow.toFixed(2)})` : ''}` : null,
    ].filter(Boolean).join(' · ') : '';
    const stageLabel = `${stage}${l && l.phase && ACTIVE[stage] ? ` · ${l.phase}` : ''}${l && l.paused ? ' · paused' : ''}`;
    return { name: r.name, rcl: r.rcl, l, stage, stageLabel, chips, active: !!ACTIVE[stage] };
  })
  // Active rebuilds first, then worst score.
  .sort((a, b) => (b.active - a.active) || ((a.l && a.l.score !== null ? a.l.score : 101) - (b.l && b.l.score !== null ? b.l.score : 101))));

const facts = computed(() => {
  const rooms = owned.value;
  const ls = rooms.map((r) => r.layout).filter(Boolean);
  const verified = ls.filter((l) => l.stage === 'verified').length;
  const active = rooms.filter((r) => r.layout && ACTIVE[r.layout.stage]).map((r) => r.name);
  const energy = ls.reduce((s, l) => s + (l.stage === 'verified' ? 0 : (l.moveEnergy || 0)), 0);
  const cpu = ls.reduce((s, l) => s + (l.recoverCpu || 0), 0);
  const L = props.layout;
  return [
    { label: 'Verified', value: `${verified}/${rooms.length}`, sub: `${ls.filter((l) => l.plan === 'ready').length} planned` },
    {
      label: 'Rebuilding', value: active.length ? active.join(', ') : 'none',
      sub: L ? `${L.auto ? `auto, ${L.wave} at a time` : 'started by hand'}${L.paused ? ' · ALL PAUSED' : ''}` : '',
    },
    { label: 'Left to rebuild', value: k(energy), sub: 'energy, rooms not yet verified' },
    { label: 'Recoverable', value: `~${Math.round(cpu * 100) / 100} CPU`, sub: 'hauling, estimate' },
  ];
});

const subtitle = computed(() => {
  const L = props.layout;
  if (!L) return 'Waiting for the bot to report';
  if (L.planning) return `Planning ${L.planning}`;
  if (L.paused) return 'All rebuilds paused';
  const active = owned.value.filter((r) => r.layout && ACTIVE[r.layout.stage]).map((r) => r.name);
  return active.length ? `Rebuilding ${active.join(', ')}` : 'No rebuild running';
});
</script>
