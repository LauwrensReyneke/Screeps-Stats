<template>
  <!-- The migration onto modular plans, all rooms at once: where each one
       stands, what each still has to move, and how it has gone over time. -->
  <div class="flex flex-col gap-5">
    <!-- Pipeline: one block per room, coloured by its step. -->
    <section id="sec-mig" class="fold card px-5 py-4">
      <header class="-mx-5 -mt-4 border-b border-slate-200 px-5 py-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 class="text-[14px] font-medium text-slate-900">Migration</h2>
        <span class="text-xs text-slate-500">
          {{ t.done }} of {{ t.rooms }} rooms done · {{ fmtCompact(t.structuresLeft) }} structures and {{ fmtCompact(t.energyLeft) }} energy left to move
        </span>
        <StatusPill v-if="t.paused" level="warning" label="all paused" />
        <span class="ml-auto text-[12px] text-slate-500">{{ t.auto ? 'rollout automatic' : 'rollout by hand' }}</span>
        <button v-if="allControl?.show" type="button" class="btn-outline h-7 px-2.5 text-[12px]" :disabled="allControl.sending" @click="$emit('toggle-all')">
          {{ allControl.paused ? 'Resume all rebuilds' : 'Pause all rebuilds' }}
        </button>
      </header>
      <div class="mt-3 flex gap-1">
        <button
          v-for="r in report.rooms" :key="r.name" type="button"
          class="group flex min-w-0 flex-1 flex-col items-center rounded-md py-1.5 transition-opacity hover:opacity-85 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
          :style="{ background: STEP_STYLE[r.step].bg }"
          :title="`${r.name}: ${stepLabel(r)}${r.moveEnergy && r.step !== 'done' ? ` · ${fmtCompact(r.moveEnergy)} energy to move` : ''}`"
          @click="$emit('open', r.name)"
        >
          <span class="truncate font-mono text-[11px] font-medium" :class="STEP_STYLE[r.step].ink">{{ r.name }}</span>
          <span class="truncate text-[10px]" :class="STEP_STYLE[r.step].ink">
            <font-awesome-icon v-if="r.stalled" :icon="faTriangleExclamation" class="mr-0.5" />{{ shortStep(r) }}
          </span>
        </button>
      </div>
      <ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
        <li v-for="s in STEPS" :key="s.key" class="flex items-center gap-1.5">
          <span class="size-2.5 rounded-sm" :style="{ background: STEP_STYLE[s.key].bg }"></span>{{ s.label }} <b class="tabular-nums text-slate-700">{{ t[s.key] }}</b>
        </li>
      </ul>

      <!-- The rooms being rebuilt now: how fast, and when they finish. -->
      <div v-if="active.length" class="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
        <button
          v-for="r in active" :key="r.name" type="button"
          class="rounded-lg border px-3 py-2 text-left transition-colors hover:border-slate-300"
          :class="r.stalled ? 'border-amber-300 bg-amber-50' : 'border-slate-200'"
          @click="$emit('open', r.name)"
        >
          <span class="flex items-baseline gap-2">
            <span class="font-mono text-[12.5px] font-medium text-slate-900">{{ r.name }}</span>
            <span class="text-xs text-slate-500">{{ stepLabel(r) }}</span>
            <span v-if="r.paused" class="text-[11px] font-medium text-amber-700">paused</span>
            <span class="ml-auto text-xs font-medium tabular-nums text-slate-700">{{ r.moving ?? '?' }} left</span>
          </span>
          <span class="mt-1 block text-xs text-slate-500">
            <template v-if="r.stalled"><b class="text-amber-700">Stalled:</b> nothing changed for {{ fmtDuration(r.unchangedMs) }}. </template>
            <template v-else-if="r.perHour">{{ r.perHour.toFixed(1) }} structures an hour<span v-if="r.etaMs"> · done in ~{{ fmtDuration(r.etaMs) }}</span>. </template>
            <template v-else-if="r.unchangedMs !== null">Unchanged for {{ fmtDuration(r.unchangedMs) }}. </template>
            {{ r.note || '' }}
          </span>
        </button>
      </div>
      <p v-else-if="report.next" class="mt-3 text-xs text-slate-500">
        Nothing rebuilding. Next, cheapest first: <button type="button" class="font-mono font-medium text-slate-700 hover:text-slate-900" @click="$emit('open', report.next.name)">{{ report.next.name }}</button>,
        {{ fmtCompact(report.next.moveEnergy || 0) }} energy, {{ report.next.left ?? '?' }} structures.
      </p>
    </section>

    <!-- What each room still has to move, phase by phase, in the rebuild's order. -->
    <section id="sec-left" class="fold card px-5 py-4">
      <header class="-mx-5 -mt-4 border-b border-slate-200 px-5 py-3 flex flex-wrap items-baseline gap-x-3">
        <h2 class="text-[14px] font-medium text-slate-900">What is left to move</h2>
        <span class="text-xs text-slate-500">structures off the plan per room and phase, in the order the rebuild removes them; the phase in progress is solid indigo; select a room for its map</span>
      </header>
      <div class="-mx-1 mt-3 overflow-x-auto px-1">
        <div class="min-w-[820px]">
          <Heatmap
            label="Structures left to move by room and phase" hue="sky" show-values cell-height="26px" label-width="6.5rem"
            :rows="rows" :cols="phaseCols" :values="phaseCells" :legend="false" @row="$emit('open', $event)"
            alt="bars" pref-key="migrationLeft" :bar-cols="PHASES"
          />
        </div>
      </div>
      <p class="mt-2.5 text-[11px] text-slate-500">
        Darker is more left in that phase. <b>Energy</b> is what moving the room costs. In all:
        <span class="inline-flex flex-wrap gap-x-2"><span v-for="p in PHASES.filter((x) => t.byPhase[x])" :key="p" class="whitespace-nowrap">{{ PHASE_LABEL[p] }} <b class="tabular-nums text-slate-700">{{ t.byPhase[p] }}</b></span></span>
      </p>
    </section>

    <!-- Each room's step over the range. -->
    <section id="sec-migtime" class="fold card px-5 py-4">
      <header class="-mx-5 -mt-4 border-b border-slate-200 px-5 py-3 flex flex-wrap items-baseline gap-x-3">
        <h2 class="text-[14px] font-medium text-slate-900">Migration over time</h2>
        <span class="text-xs text-slate-500">the rooms whose step changed in the range, and when; the rest held one step throughout</span>
      </header>
      <p v-if="!timeCols.length" class="py-6 text-center text-[13px] text-slate-400">
        Recorded from this update on: the history did not keep rebuild stages before it.
      </p>
      <template v-else>
        <!-- Only rooms that changed get a strip: one cell per point, coloured by
             step, so a change reads as a step. Their transitions in words below. -->
        <div v-if="timeRows.length" class="-mx-1 mt-3 overflow-x-auto px-1">
          <div class="min-w-[560px]">
            <Heatmap
              label="Migration step by room over time" :rows="timeRows" :cols="timeCols" :values="timeCells" :head-every="headEvery"
              cell-height="18px" label-width="6.5rem" head-align="text-left" :legend="false" @row="$emit('open', $event)"
            />
          </div>
        </div>
        <ul v-if="transitions.length" class="mt-3 space-y-1 text-[12px] text-slate-600">
          <li v-for="t in transitions" :key="t.name">
            <button type="button" class="font-mono font-medium text-slate-900 hover:text-slate-600" @click="$emit('open', t.name)">{{ t.name }}</button>:
            <span v-for="(c, i) in t.changes" :key="i"><span v-if="i"> → </span>{{ c.label }} <span class="font-mono text-[11px] text-slate-400">{{ c.at }}</span></span>
          </li>
        </ul>
        <p v-if="steady.length" class="mt-3 text-[12px] text-slate-500">
          <span v-for="(g, i) in steady" :key="g.step"><span v-if="i"> · </span>{{ g.rooms.length }} room{{ g.rooms.length === 1 ? '' : 's' }} {{ g.label.toLowerCase() }} throughout</span>
        </p>
      </template>
    </section>
  </div>
</template>

<script setup>
import StatusPill from './StatusPill.vue';
import { computed } from 'vue';
import { faRoute, faTableCells, faChartGantt, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import Heatmap from './Heatmap.vue';
import { PHASES, PHASE_LABEL, STEPS } from '../lib/migration.js';
import { fmtCompact, fmtDuration, fmtTime, fmtDateTime } from '../lib/format.js';

const props = defineProps({
  // migrationReport()
  report: { type: Object, required: true },
  // The empire-wide pause from the layout view: { show, paused, sending }.
  allControl: { type: Object, default: null },
});
defineEmits(['open', 'toggle-all']);

const t = computed(() => props.report.totals);
const active = computed(() => props.report.rooms.filter((r) => r.active));

// One colour per step, from the theme: waiting and planned recede, banking
// and moving stand out, done is quietly green.
const STEP_STYLE = {
  waiting: { bg: 'rgb(var(--c-slate-100))', ink: 'text-slate-500' },
  planned: { bg: 'rgb(var(--c-slate-200))', ink: 'text-slate-700' },
  banking: { bg: 'rgb(var(--c-amber-500) / 0.8)', ink: 'text-snow' },
  moving: { bg: 'rgb(var(--c-indigo-500) / 0.9)', ink: 'text-snow' },
  done: { bg: 'rgb(var(--c-emerald-500) / 0.55)', ink: 'text-snow' },
};
const stepLabel = (r) => (r.step === 'moving' ? `moving: ${r.phase || r.stage}` : STEPS.find((s) => s.key === r.step)?.label || r.step);
const shortStep = (r) => (r.step === 'moving' ? (r.phase || 'moving') : r.step === 'waiting' ? 'no plan' : r.step);

// ── rooms × phases ─────────────────────────────────────────────────────────
const rows = computed(() => props.report.rooms.map((r) => ({ key: r.name, label: r.name, sub: `RCL${r.rcl}` })));
const phaseCols = computed(() => [
  { key: 'step', label: 'Step' },
  ...PHASES.map((p) => ({ key: p, label: PHASE_LABEL[p] })),
  { key: 'left', label: 'Left', title: 'Structures left in all' },
  { key: 'energy', label: 'Energy', title: 'Energy to move the room' },
]);
// One scale for every phase, square-rooted: a lone storage reads as little,
// 46 extensions as a lot, and 3 towers still shows.
const phaseMax = computed(() => Math.max(1, ...props.report.rooms.flatMap((r) => PHASES.map((p) => r.phases?.[p] || 0))));
const phaseT = (n) => Math.sqrt(n / phaseMax.value);
const leftMax = computed(() => Math.max(1, ...props.report.rooms.map((r) => r.left || 0)));
const energyMax = computed(() => Math.max(1, ...props.report.rooms.map((r) => r.moveEnergy || 0)));
const phaseCells = computed(() => props.report.rooms.map((r) => {
  const done = r.step === 'done';
  return [
    { v: null, bg: STEP_STYLE[r.step].bg, ink: STEP_STYLE[r.step].ink, text: shortStep(r), note: stepLabel(r) },
    ...PHASES.map((p) => {
      const n = r.phases?.[p];
      if (n === undefined || n === null) return null;
      const current = r.step === 'moving' && r.phase === p;
      if (current) return { v: n, text: String(n), bg: 'rgb(var(--c-indigo-500))', ink: 'text-snow', note: 'in progress now' };
      if (!n) return { v: 0, text: done ? '✓' : '·', t: 0, note: 'nothing to move' };
      return { v: n, t: phaseT(n), text: String(n), note: `${n} to move` };
    }),
    done ? { v: 0, text: '✓', t: 0 } : { v: r.left, t: (r.left || 0) / leftMax.value, text: r.left === null ? '—' : String(r.left), note: 'structures left' },
    done ? { v: 0, text: '✓', t: 0 } : { v: r.moveEnergy, t: (r.moveEnergy || 0) / energyMax.value, hue: 'amber', text: r.moveEnergy ? fmtCompact(r.moveEnergy) : '—', note: 'energy to move' },
  ];
}));

// ── rooms × time ───────────────────────────────────────────────────────────
// A room whose step changed in the range (a planned room's count of what is
// left moves as its plan is recomputed: that is not a change of step); the
// rest held one step throughout and are summarised in a line.
const changed = (r) => new Set(r.history.map((h) => h.step)).size > 1;
const timeRows = computed(() => [...props.report.rooms].filter(changed).sort((a, b) => a.name.localeCompare(b.name)).map((r) => ({ key: r.name, label: r.name })));
const stepLabelOf = (k) => STEPS.find((x) => x.key === k)?.label || k;
const transitions = computed(() => [...props.report.rooms].filter(changed).map((r) => {
  const changes = [];
  for (const h of [...r.history].sort((a, b) => a.ts - b.ts)) {
    if (!changes.length || changes.at(-1).step !== h.step) changes.push({ step: h.step, label: stepLabelOf(h.step), at: fmtTime(h.ts) });
  }
  return { name: r.name, changes };
}));
const steady = computed(() => {
  const by = new Map();
  for (const r of props.report.rooms.filter((x) => x.history.length && !changed(x))) {
    const step = r.history.at(-1).step;
    if (!by.has(step)) by.set(step, []);
    by.get(step).push(r.name);
  }
  return [...by.entries()].map(([step, rooms]) => ({ step, label: stepLabelOf(step), rooms }));
});
const timeCols = computed(() => {
  const ts = new Set();
  for (const r of props.report.rooms) for (const h of r.history) ts.add(h.ts);
  const keys = [...ts].sort((a, b) => a - b);
  const span = keys.length > 1 ? keys.at(-1) - keys[0] : 0;
  const label = span > 36 * 3_600_000 ? fmtDateTime : fmtTime;
  return keys.map((k) => ({ key: k, label: label(k), title: fmtDateTime(k) }));
});
const headEvery = computed(() => Math.max(1, Math.ceil(timeCols.value.length / 6)));
const timeCells = computed(() => timeRows.value.map((row) => {
  const r = props.report.rooms.find((x) => x.name === row.key);
  const at = new Map(r.history.map((h) => [h.ts, h]));
  return timeCols.value.map((c) => {
    const h = at.get(c.key);
    if (!h) return null;
    const st = STEP_STYLE[h.step];
    return { v: h.moving, bg: st.bg, ink: st.ink, text: '', note: `${STEPS.find((s) => s.key === h.step)?.label}${h.moving !== null && h.moving !== undefined ? ` · ${h.moving} left` : ''}` };
  });
}));
</script>
