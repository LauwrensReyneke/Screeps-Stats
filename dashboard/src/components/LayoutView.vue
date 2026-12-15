<template>
  <div class="space-y-6">
    <!-- ── Focus: what is happening, what comes next, what it costs ───────── -->
    <section class="card px-5 py-4">
      <dl class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div v-for="f in focus" :key="f.label" class="rounded-xl bg-slate-50 px-3 py-2">
          <dt class="text-[11px] font-bold uppercase tracking-wide text-slate-400">{{ f.label }}</dt>
          <dd class="mt-0.5 truncate text-base font-extrabold tabular-nums text-slate-900" :title="f.value">{{ f.value }}</dd>
          <dd class="text-[11px] text-slate-500">{{ f.sub }}</dd>
        </div>
      </dl>
      <p v-if="!hasSummaries" class="mt-3 text-xs text-amber-700">
        No layout data in the stats frame yet: the bot reports it once each room is planned. If this persists, restart the
        dashboard's API server (<code>npm run dev</code>) so it runs the current code.
      </p>
    </section>

    <div class="grid gap-6 lg:grid-cols-[minmax(260px,320px)_1fr]">
      <!-- ── Rooms ─────────────────────────────────────────────────────────── -->
      <section class="card self-start p-3">
        <template v-for="g in groups" :key="g.label">
          <h3 v-if="g.rooms.length" class="px-2 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">{{ g.label }}</h3>
          <button
            v-for="r in g.rooms" :key="r.name" type="button"
            class="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors"
            :class="r.name === selected ? 'bg-indigo-50 ring-1 ring-indigo-200' : 'hover:bg-slate-50'"
            @click="select(r.name)"
          >
            <span class="min-w-0">
              <span class="block text-sm font-bold text-slate-900">{{ r.name }} <span class="text-xs font-semibold text-slate-400">RCL {{ r.rcl }}</span></span>
              <span class="block truncate text-[11px] text-slate-500">{{ r.line }}</span>
            </span>
            <span class="shrink-0 text-right">
              <span class="block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide" :class="STEP_CLASS[r.step]">{{ r.stepLabel }}</span>
              <span class="mt-0.5 block text-[11px] tabular-nums text-slate-500">{{ r.costText }}</span>
            </span>
          </button>
        </template>
      </section>

      <!-- ── The selected room ─────────────────────────────────────────────── -->
      <section v-if="sel" class="card px-5 py-4">
        <header class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="text-lg font-extrabold text-slate-900">{{ sel.name }} <span class="text-sm font-semibold text-slate-400">RCL {{ sel.rcl }}</span></h2>
            <p class="text-xs text-slate-500">{{ sel.headline }}</p>
          </div>
          <TabSwitch v-model="mode" :tabs="MODES" />
        </header>

        <!-- Stage -->
        <ol class="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          <template v-for="(s, i) in STEPS" :key="s.key">
            <li class="rounded-full px-2.5 py-1"
              :class="s.key === sel.step ? STEP_CLASS[s.key] + ' ring-2 ring-offset-1 ring-indigo-300' : stepIndex(s.key) < stepIndex(sel.step) ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'">
              {{ s.label }}
            </li>
            <li v-if="i < STEPS.length - 1" class="text-slate-300" aria-hidden="true">→</li>
          </template>
        </ol>
        <p v-if="sel.l && sel.l.note && sel.step !== 'planned'" class="mt-2 text-xs text-indigo-700">{{ sel.l.note }}</p>
        <p v-if="sel.l && sel.l.manual" class="mt-1 text-xs text-amber-700">Needs a person: {{ sel.l.manual }}</p>

        <!-- Phases: what is left to remove, in the order the rebuild works -->
        <div v-if="phaseRows.length" class="mt-3">
          <div class="text-[11px] font-bold uppercase tracking-wide text-slate-400">Removal order (what is left)</div>
          <div class="mt-1 flex flex-wrap gap-1.5">
            <span v-for="p in phaseRows" :key="p.key" class="rounded-md px-2 py-0.5 text-[11px] tabular-nums"
              :class="p.current ? 'bg-indigo-100 font-bold text-indigo-800' : p.n ? 'bg-slate-100 text-slate-700' : 'bg-slate-50 text-slate-300'"
              :title="PHASE_TEXT[p.key]">
              {{ p.label }} {{ p.n }}<span v-if="p.cost"> · {{ k(p.cost) }}</span>
            </span>
          </div>
        </div>

        <div class="mt-4 grid gap-5 xl:grid-cols-[minmax(0,1fr)_260px]">
          <div>
            <div v-if="detailState === 'loading'" class="flex aspect-square items-center justify-center rounded-lg bg-slate-50 text-xs text-slate-400">Loading the map…</div>
            <div v-else-if="detailState === 'error'" class="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg bg-slate-50 p-4 text-center text-xs text-rose-600">
              <span>{{ detailError }}</span>
              <span class="text-slate-500">The map needs the API server's /api/layout route: restart it with <code>npm run dev</code>.</span>
            </div>
            <LayoutMap v-else-if="detail" :room="sel.name" :terrain="detail.terrain" :current="detail.current" :plan="detail.plan"
              :diff="detail.diff" :sources="detail.sources" :mineral="detail.mineral" :controller="detail.controller" :mode="mode" />
            <p class="mt-1 text-[11px] text-slate-400">{{ MODE_HELP[mode] }}</p>
          </div>

          <aside class="space-y-4 text-xs">
            <dl class="space-y-2">
              <div v-for="f in facts" :key="f.label">
                <dt class="text-[11px] font-bold uppercase tracking-wide text-slate-400">{{ f.label }}</dt>
                <dd class="text-sm font-bold tabular-nums text-slate-900">{{ f.value }}</dd>
                <dd v-if="f.sub" class="text-[11px] text-slate-500">{{ f.sub }}</dd>
              </div>
            </dl>
            <div v-if="sel.l && sel.l.issues && sel.l.issues.length">
              <div class="text-[11px] font-bold uppercase tracking-wide text-slate-400">Audit</div>
              <ul class="mt-1 space-y-0.5">
                <li v-for="(i, n) in sel.l.issues" :key="n" class="text-[11px] text-slate-600">· {{ i }}</li>
              </ul>
            </div>
            <div>
              <div class="text-[11px] font-bold uppercase tracking-wide text-slate-400">Console</div>
              <ul class="mt-1 space-y-1">
                <li v-for="c in commands" :key="c.cmd">
                  <button type="button" class="group flex w-full items-center justify-between gap-2 rounded-md bg-slate-100 px-2 py-1 text-left font-mono text-[11px] text-slate-800 hover:bg-slate-200"
                    :title="c.what" @click="copy(c.cmd)">
                    <span class="truncate">{{ c.cmd }}</span>
                    <span class="shrink-0 font-sans text-[10px] font-bold uppercase text-slate-400 group-hover:text-indigo-600">{{ copied === c.cmd ? 'copied' : 'copy' }}</span>
                  </button>
                  <span class="text-[10px] text-slate-400">{{ c.what }}</span>
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, onUnmounted, ref, watch } from 'vue';
import TabSwitch from './TabSwitch.vue';
import LayoutMap from './LayoutMap.vue';

const props = defineProps({
  rooms: { type: Array, default: () => [] },
  layout: { type: Object, default: null },
});

const STEPS = [
  { key: 'planned', label: 'Planned' },
  { key: 'banking', label: 'Banking energy' },
  { key: 'moving', label: 'Moving' },
  { key: 'done', label: 'Done' },
];
const STEP_CLASS = {
  waiting: 'bg-slate-100 text-slate-500',
  planned: 'bg-slate-100 text-slate-600',
  banking: 'bg-amber-100 text-amber-800',
  moving: 'bg-indigo-100 text-indigo-700',
  done: 'bg-emerald-100 text-emerald-700',
};
const stepIndex = (s) => STEPS.findIndex((x) => x.key === s);
const MODES = [
  { key: 'changes', label: 'Changes' },
  { key: 'plan', label: 'Plan' },
  { key: 'now', label: 'Now' },
];
const MODE_HELP = {
  changes: 'What a rebuild does: faded = kept, red cross = removed, dashed green = built.',
  plan: 'The full modular plan at RCL8.',
  now: 'What stands in the room now.',
};
const PHASES = ['clear', 'extensions', 'links', 'containers', 'towers', 'labs', 'spawns', 'hub', 'storage', 'terminal', 'cleanup'];
const PHASE_LABEL = { clear: 'Clear', extensions: 'Extensions', links: 'Links', containers: 'Containers', towers: 'Towers', labs: 'Labs',
  spawns: 'Spawns', hub: 'Hub', storage: 'Storage', terminal: 'Terminal', cleanup: 'Cleanup' };
const PHASE_TEXT = {
  clear: 'Roads and walls on planned tiles',
  extensions: 'Up to 10 at a time, never below half the allowance',
  links: 'Links not where the plan puts them',
  containers: 'Containers not where the plan puts them',
  towers: 'One at a time, never below two',
  labs: 'Emptied by lorries first',
  spawns: 'One at a time, never the last one',
  hub: 'Factory, power spawn, nuker, observer (emptied first)',
  storage: 'Emptied into the terminal first',
  terminal: 'Emptied into storage first',
  cleanup: 'Leftover roads and ramparts, once the new line stands',
};

const k = (n) => `${Math.round((n || 0) / 1000).toLocaleString('en')}K`;
const ACTIVE = { staging: true, deconstructing: true, rebuilding: true };

function stepOf(l) {
  if (!l || l.plan === 'pending') return 'waiting';
  if (l.plan === 'none') return 'waiting';
  if (l.stage === 'verified') return 'done';
  if (l.stage === 'staging') return 'banking';
  if (l.stage === 'deconstructing' || l.stage === 'rebuilding') return 'moving';
  return 'planned';
}

const owned = computed(() => props.rooms.filter((r) => r.owned));
const hasSummaries = computed(() => owned.value.some((r) => r.layout));

const view = computed(() => owned.value.map((r) => {
  const l = r.layout || null;
  const step = stepOf(l);
  const cost = l ? (l.moveEnergy ?? l.planStats?.moveCost ?? null) : null;
  const stepLabel = step === 'waiting' ? (l && l.plan === 'none' ? 'no fit' : 'planning')
    : step === 'moving' ? (l.phase || 'moving') : STEPS.find((s) => s.key === step).label;
  const line = step === 'moving' || step === 'banking' ? (l.note || '')
    : step === 'done' ? (l.note || 'on its plan')
    : l && l.score != null ? `audit ${l.score}/100 · ${l.moving ?? '?'} to move` : 'waiting for its plan';
  return {
    name: r.name, rcl: r.rcl, l, step, stepLabel, line, cost,
    costText: cost != null && step !== 'done' ? k(cost) : '',
    headline: step === 'waiting' ? 'Planning runs one room at a time, while the bucket is above 4,000.'
      : step === 'planned' ? (cost != null ? `Moving onto its plan costs ${k(cost)} energy.` : 'Planned.')
      : step === 'banking' ? 'Banking energy before anything is removed; neighbours ship it by terminal.'
      : step === 'moving' ? `Moving onto its plan, phase: ${l.phase || '…'}.` : 'Built to its plan.',
  };
}));

// Up next: the cheapest planned room first (the pilot plan: small rooms
// first, measure, then the expensive ones).
const groups = computed(() => {
  const v = view.value;
  const byCost = (a, b) => (a.cost ?? Infinity) - (b.cost ?? Infinity);
  return [
    { label: 'Rebuilding', rooms: v.filter((r) => r.step === 'banking' || r.step === 'moving') },
    { label: 'Up next (cheapest first)', rooms: v.filter((r) => r.step === 'planned').sort(byCost) },
    { label: 'Done', rooms: v.filter((r) => r.step === 'done') },
    { label: 'Waiting for a plan', rooms: v.filter((r) => r.step === 'waiting') },
  ];
});
const nextRoom = computed(() => groups.value[1].rooms[0] || null);

const focus = computed(() => {
  const v = view.value;
  const active = v.filter((r) => r.step === 'banking' || r.step === 'moving');
  const done = v.filter((r) => r.step === 'done').length;
  const left = v.filter((r) => r.step !== 'done').reduce((n, r) => n + (r.cost || 0), 0);
  const pilots = v.filter((r) => r.l && r.l.cpuBefore != null && r.l.cpuNow != null);
  let pilot = { value: 'not yet', sub: 'starts with the first rebuild (layout.pilot)' };
  if (pilots.length) {
    const d = pilots.reduce((n, r) => n + (r.l.cpuNow - r.l.cpuBefore), 0);
    pilot = {
      value: `${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(2)} CPU`,
      sub: `creep CPU in ${pilots.map((r) => r.name).join(', ')} since its rebuild began${d > 0 ? ': hold the rollout' : ''}`,
    };
  }
  const L = props.layout;
  return [
    {
      label: 'Now',
      value: active.length ? active.map((r) => `${r.name} · ${r.stepLabel}`).join(', ') : L?.planning ? `planning ${L.planning}` : 'nothing rebuilding',
      sub: active.length ? (active[0].l?.note || '') : nextRoom.value ? `next: ${nextRoom.value.name}, ${k(nextRoom.value.cost)}` : '',
    },
    { label: 'Progress', value: `${done}/${v.length} done`, sub: `${v.filter((r) => r.step === 'planned').length} planned, ${v.filter((r) => r.step === 'waiting').length} waiting for a plan` },
    { label: 'Energy left to move', value: k(left), sub: 'all rooms not yet done' },
    { label: 'Pilot', ...pilot },
  ];
});

// ── Selection and the map ─────────────────────────────────────────────────
const selected = ref(null);
const mode = ref('changes');
const sel = computed(() => view.value.find((r) => r.name === selected.value) || null);

const detail = ref(null);
const detailState = ref('idle');
const detailError = ref('');
let timer = null;
async function load(name) {
  if (!name) return;
  if (!detail.value || detail.value.room !== name) detailState.value = 'loading';
  try {
    const r = await fetch(`/api/layout?room=${encodeURIComponent(name)}`);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    if (selected.value !== name) return;
    detail.value = j;
    detailState.value = 'ok';
  } catch (e) {
    if (selected.value !== name) return;
    detailError.value = `Couldn't load ${name}: ${e.message}`;
    detailState.value = 'error';
  }
}
function select(name) {
  selected.value = name;
  load(name);
  clearInterval(timer);
  timer = setInterval(() => load(selected.value), 120_000);
}
onUnmounted(() => clearInterval(timer));
// Select the room in focus once rooms are known (after load/select exist).
watch(groups, (g) => {
  if (selected.value && view.value.some((r) => r.name === selected.value)) return;
  const first = g[0].rooms[0] || g[1].rooms[0] || g[2].rooms[0] || g[3].rooms[0];
  if (first) select(first.name);
}, { immediate: true });

const phaseRows = computed(() => {
  const s = sel.value;
  if (!s || s.step === 'waiting') return [];
  const live = detail.value && detail.value.room === s.name && detail.value.diff ? detail.value.diff.byPhase : null;
  const counts = live ? Object.fromEntries(PHASES.map((p) => [p, live[p]?.count || 0])) : (s.l?.phases || null);
  if (!counts) return [];
  return PHASES.map((p) => ({ key: p, label: PHASE_LABEL[p], n: counts[p] || 0, cost: live ? live[p]?.cost || 0 : 0, current: s.l?.phase === p }));
});

const facts = computed(() => {
  const s = sel.value;
  if (!s) return [];
  const l = s.l || {};
  const ps = l.planStats || {};
  const d = detail.value && detail.value.room === s.name ? detail.value.diff : null;
  const move = d ? Object.values(d.byPhase).reduce((n, p) => n + p.cost, 0) : (l.moveEnergy ?? ps.moveCost);
  const bank = l.bank || (move != null ? Math.max(60000, Math.min(250000, 30000 + Math.round(move / 4))) : null);
  const out = [];
  if (move != null) out.push({ label: 'Moving costs', value: `${k(move)} energy`, sub: d ? `${d.remove.filter((r) => r.cost).length} structures rebuilt elsewhere; ${d.keep.length} stay` : '' });
  if (bank && s.step !== 'done') out.push({ label: 'Banks first', value: `${k(bank)} energy`, sub: 'before anything is removed' });
  if (l.recoverEnergy != null || l.recoverCpu != null) {
    out.push({ label: 'Saves', value: `~${l.recoverEnergy ?? 0} energy / 1K ticks`, sub: l.recoverCpu != null ? `~${l.recoverCpu} CPU a tick of hauling (estimate)` : '' });
  }
  if (l.cpuBefore != null) out.push({ label: 'Pilot', value: l.cpuNow != null ? `${l.cpuBefore.toFixed(2)} → ${l.cpuNow.toFixed(2)} CPU` : `${l.cpuBefore.toFixed(2)} CPU before`, sub: l.crewNow != null ? `crew ${l.crewNow.toFixed(2)} of it` : 'creep CPU a tick, before the rebuild and now' });
  if (ps.towerMin != null || ps.ramparts != null) {
    out.push({ label: 'Plan', value: `${ps.towerMin != null ? `${ps.towerMin.toLocaleString('en')} at the weakest rampart` : 'no rampart line'}`,
      sub: `${ps.ramparts ?? '?'} ramparts · labs ${ps.labWalk ?? '?'} steps from the terminal (all ten)` });
  }
  if (d && d.buildCost) out.push({ label: 'Still to build for the full plan', value: `${k(d.buildCost)} energy`, sub: 'everything up to RCL8, including what the room has yet to grow into' });
  return out;
});

const commands = computed(() => {
  const s = sel.value;
  if (!s) return [];
  const q = `'${s.name}'`;
  const out = [{ cmd: `layout.preview(${q})`, what: 'map in the console and a room visual for 100 ticks' }];
  if (s.step === 'planned') out.push({ cmd: `layout.start(${q})`, what: 'begin: bank energy, then move batch by batch' });
  if (s.step === 'banking' || s.step === 'moving') {
    out.push(s.l?.paused ? { cmd: `layout.resume(${q})`, what: 'carry on' } : { cmd: `layout.pause(${q})`, what: 'stop removing; nothing is undone' });
  }
  if (s.step === 'banking') out.push({ cmd: `layout.stop(${q})`, what: 'back to planned (nothing removed yet)' });
  if (s.step !== 'planned' && s.step !== 'waiting') out.push({ cmd: `layout.pilot(${q})`, what: 'creep CPU before vs now' });
  out.push({ cmd: 'layout.status()', what: 'every room\'s stage in the console' });
  return out;
});

const copied = ref('');
async function copy(text) {
  try { await navigator.clipboard.writeText(text); copied.value = text; setTimeout(() => { if (copied.value === text) copied.value = ''; }, 1500); } catch { copied.value = ''; }
}
</script>
