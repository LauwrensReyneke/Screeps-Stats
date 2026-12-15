<template>
  <Panel title="Layout" :icon="faRulerCombined" :subtitle="subtitle">
    <template #info>
      Each room is audited against its base plan (the stamp around its anchor) about every 1,500 ticks. It loses score for
      structures off their stamp tiles, solid structures on the core's walkway, anything short of what its RCL allows,
      labs no reaction can reach, and long fill walks. The remodel works one room at a time: it removes one misplaced
      structure, places its replacement on a free stamp tile, and waits until that is built. It only makes a move when
      the walk from storage gets no longer and the room has the rebuild cost banked above 20K. Storage, terminal,
      factory, nuker and power spawn are never moved automatically; they are counted as manual.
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
            <span v-if="r.active" class="ml-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-indigo-700">remodelling</span>
          </span>
          <span v-if="r.layout" class="text-xs text-slate-500 tabular-nums">
            <span class="text-sm font-extrabold text-slate-900">{{ r.layout.score }}</span>/100 · {{ word(r.layout) }}
          </span>
          <span v-else class="text-xs text-slate-400">audit pending</span>
        </div>
        <template v-if="r.layout">
          <Meter class="mt-1.5" :value="r.layout.score" :max="100" :status="status(r.layout)" :label="`${r.name} layout score`" thin />
          <p class="mt-1 text-[11px] text-slate-500">{{ r.chips }}</p>
          <ul v-if="r.layout.issues.length" class="mt-1 space-y-0.5">
            <li v-for="(i, n) in r.layout.issues.slice(0, 3)" :key="n" class="text-[11px] text-slate-600">· {{ i }}</li>
          </ul>
        </template>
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
  tick: { type: Number, default: 0 },
});

// State is never colour alone: word() prints the same verdict.
const status = (l) => (l.perfect || l.score >= 95 ? 'good' : l.score >= 75 ? 'warning' : 'critical');
const word = (l) => (l.perfect ? 'perfect' : l.score >= 95 ? 'nearly there' : l.score >= 75 ? 'off-plan' : 'needs work');

const finished = (n) => (n === 1 ? '1 room finished' : `${n} rooms finished`);

const owned = computed(() => props.rooms.filter((r) => r.owned));

const list = computed(() => owned.value
  .map((r) => {
    const l = r.layout;
    const chips = l ? [
      `${l.strays} off-plan`,
      `${l.blocked} blocking`,
      l.manual ? `${l.manual} manual` : null,
      // A room with one or two labs has only its boost lab: no reaction to judge.
      l.labs && Number(l.labs.split('/')[1]) >= 3 ? `labs ${l.labs} reacting` : null,
      `fill walk ${l.fill} steps`,
      l.towerMin !== null ? `towers ${l.towerMin.toLocaleString('en')} min at the walls` : null,
    ].filter(Boolean).join(' · ') : '';
    return { name: r.name, rcl: r.rcl, layout: l, chips, active: props.layout?.active === r.name };
  })
  .sort((a, b) => (a.layout ? a.layout.score : 101) - (b.layout ? b.layout.score : 101)));

const facts = computed(() => {
  const audited = owned.value.filter((r) => r.layout);
  const perfect = audited.filter((r) => r.layout.perfect).length;
  const avg = audited.length ? Math.round(audited.reduce((s, r) => s + r.layout.score, 0) / audited.length) : null;
  const L = props.layout;
  const p = L?.pending;
  return [
    { label: 'Perfect', value: `${perfect}/${owned.value.length}`, sub: `${audited.length} audited` },
    { label: 'Average score', value: avg === null ? '—' : String(avg), sub: 'out of 100' },
    {
      label: 'Remodelling', value: L?.off ? 'off' : (L?.active || 'idle'),
      sub: p ? `moving ${p.n} ${p.type}, ${props.tick ? (props.tick - p.since).toLocaleString('en') : '?'} ticks`
        : L?.waiting ? `waiting: ${L.waiting}` : L?.off ? 'Memory.layout.off' : 'nothing in progress',
    },
    { label: 'Moved', value: (L?.moves || 0).toLocaleString('en'), sub: finished((L?.done || []).length) },
  ];
});

const subtitle = computed(() => {
  const L = props.layout;
  if (!L) return 'Waiting for the bot to report';
  if (L.off) return 'Remodel switched off';
  return L.active ? `Working on ${L.active}` : 'No room needs an automatic move';
});
</script>
