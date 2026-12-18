<template>
  <div>
    <div class="relative">
      <svg
        viewBox="0 0 50 50" class="block w-full select-none rounded-lg" :style="{ background: pal.plain }"
        role="img" :aria-label="`Map of ${room}: ${MODE_TEXT[mode]}`"
        @mousemove="hover" @mouseleave="tile = null"
      >
        <path :d="terrainPath.swamp" :fill="pal.swamp" />
        <path :d="terrainPath.wall" :fill="pal.wall" />
        <!-- Roads under everything -->
        <rect v-for="r in roads" :key="`r${r.x},${r.y},${r.kind}`" :x="r.x + 0.3" :y="r.y + 0.3" width="0.4" height="0.4"
          :fill="r.kind === 'remove' ? pal.remove : r.kind === 'build' ? pal.build : pal.road" :opacity="r.kind === 'keep' && mode === 'changes' ? 0.5 : 1" />
        <!-- Structures -->
        <g v-for="s in solids" :key="`s${s.x},${s.y},${s.t},${s.kind}`">
          <rect :x="s.x + 0.1" :y="s.y + 0.1" width="0.8" height="0.8" rx="0.15"
            :fill="s.kind === 'remove' ? 'none' : TYPE[s.t]?.c || '#999'"
            :opacity="s.kind === 'keep' && mode === 'changes' ? 0.35 : 1"
            :stroke="s.kind === 'remove' ? pal.remove : s.kind === 'build' ? pal.build : 'none'"
            :stroke-width="s.kind === 'none' || s.kind === 'keep' ? 0 : 0.14"
            :stroke-dasharray="s.kind === 'build' ? '0.25 0.15' : undefined" />
          <path v-if="s.kind === 'remove'" :d="`M${s.x + 0.25} ${s.y + 0.25}L${s.x + 0.75} ${s.y + 0.75}M${s.x + 0.75} ${s.y + 0.25}L${s.x + 0.25} ${s.y + 0.75}`"
            :stroke="pal.remove" stroke-width="0.12" />
        </g>
        <!-- Ramparts -->
        <rect v-for="r in ramps" :key="`R${r.x},${r.y},${r.kind}`" :x="r.x + 0.04" :y="r.y + 0.04" width="0.92" height="0.92" fill="none"
          :stroke="r.kind === 'remove' ? pal.remove : r.kind === 'build' ? pal.build : pal.rampart" stroke-width="0.08"
          :stroke-dasharray="r.kind === 'build' ? '0.2 0.12' : undefined" />
        <!-- Sources, mineral, controller -->
        <circle v-for="s in sources" :key="`src${s.x},${s.y}`" :cx="s.x + 0.5" :cy="s.y + 0.5" r="0.45" fill="#facc15" stroke="#854d0e" stroke-width="0.08" />
        <circle v-if="mineral" :cx="mineral.x + 0.5" :cy="mineral.y + 0.5" r="0.45" fill="#e5e7eb" stroke="#475569" stroke-width="0.08" />
        <rect v-if="controller" :x="controller.x" :y="controller.y" width="1" height="1" rx="0.5" fill="#0f172a" stroke="#facc15" stroke-width="0.12" />
        <!-- Stationary tiles in the plan -->
        <template v-if="plan && mode !== 'now'">
          <circle v-if="plan.queen" :cx="plan.queen.x + 0.5" :cy="plan.queen.y + 0.5" r="0.32" fill="#d946ef" />
          <circle v-for="f in plan.fillers || []" :key="`f${f.x},${f.y}`" :cx="f.x + 0.5" :cy="f.y + 0.5" r="0.26" fill="#22d3ee" />
          <circle v-for="u in plan.upgrade || []" :key="`u${u.x},${u.y}`" :cx="u.x + 0.5" :cy="u.y + 0.5" r="0.2" fill="#4ade80" opacity="0.8" />
        </template>
        <rect v-if="tile" :x="tile.x" :y="tile.y" width="1" height="1" fill="none" :stroke="pal.cursor" stroke-width="0.1" />
      </svg>
    </div>
    <!-- The tile under the cursor: a fixed line, so it stays in view however the map is scrolled. -->
    <p class="mt-2 min-h-[2.25rem] rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] leading-snug text-slate-600" aria-live="polite">
      <template v-if="tile">
        <span class="font-medium text-slate-900">({{ tile.x }}, {{ tile.y }}) {{ tile.terrain }}</span>
        · now: {{ tile.now || 'empty' }}<template v-if="plan"> · plan: {{ tile.plan || 'nothing' }}</template>
        <span v-if="tile.action" class="ml-1 font-medium" :class="tile.actionClass">· {{ tile.action }}</span>
      </template>
      <span v-else class="text-slate-400">Point at a tile to see what stands there now, what the plan puts there, and what the rebuild does with it.</span>
    </p>
    <ul class="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
      <li v-for="l in legend" :key="l.label" class="flex items-center gap-1">
        <span class="inline-block h-2.5 w-2.5 rounded-sm" :style="l.style"></span>{{ l.label }}
      </li>
    </ul>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { isDark } from '../lib/theme.js';

const props = defineProps({
  room: { type: String, required: true },
  terrain: { type: String, required: true },
  current: { type: Array, default: () => [] },
  plan: { type: Object, default: null },
  diff: { type: Object, default: null },
  sources: { type: Array, default: () => [] },
  mineral: { type: Object, default: null },
  controller: { type: Object, default: null },
  // 'changes' | 'plan' | 'now'
  mode: { type: String, default: 'changes' },
});

const MODE_TEXT = { changes: 'what a rebuild keeps, removes and builds', plan: 'the modular plan', now: 'what stands now' };

// Colours by structure type; the same in both themes (they sit on a mid tone).
const TYPE = {
  spawn: { c: '#f59e0b', label: 'spawn' },
  extension: { c: '#fde047', label: 'extension' },
  tower: { c: '#8b5cf6', label: 'tower' },
  storage: { c: '#3b82f6', label: 'storage' },
  terminal: { c: '#06b6d4', label: 'terminal' },
  link: { c: '#c084fc', label: 'link' },
  lab: { c: '#ec4899', label: 'lab' },
  factory: { c: '#94a3b8', label: 'factory' },
  powerSpawn: { c: '#fb7185', label: 'power spawn' },
  nuker: { c: '#84cc16', label: 'nuker' },
  observer: { c: '#2dd4bf', label: 'observer' },
  container: { c: '#b45309', label: 'container' },
  extractor: { c: '#78716c', label: 'extractor' },
  constructedWall: { c: '#334155', label: 'wall' },
};

const pal = computed(() => (isDark.value
  ? { plain: '#1e293b', swamp: '#283a2c', wall: '#0b1120', road: '#64748b', rampart: '#34d399', remove: '#f87171', build: '#4ade80', cursor: '#f8fafc' }
  : { plain: '#e2e8f0', swamp: '#cfe0c8', wall: '#475569', road: '#94a3b8', rampart: '#059669', remove: '#dc2626', build: '#16a34a', cursor: '#0f172a' }));

/** Walls and swamp as two paths of row runs: two elements, not 2,500. */
const terrainPath = computed(() => {
  let wall = '', swamp = '';
  for (let y = 0; y < 50; y++) {
    for (const [code, add] of [[1, (d) => { wall += d; }], [2, (d) => { swamp += d; }]]) {
      let x = 0;
      while (x < 50) {
        const v = +props.terrain[y * 50 + x];
        if ((v & code) === code && !(code === 2 && (v & 1))) {
          let e = x;
          while (e < 50) { const w = +props.terrain[y * 50 + e]; if (!((w & code) === code && !(code === 2 && (w & 1)))) break; e++; }
          add(`M${x} ${y}h${e - x}v1h${x - e}z`);
          x = e;
        } else x++;
      }
    }
  }
  return { wall, swamp };
});

const k = (x, y) => y * 50 + x;

/** What to draw, with how each piece changes: keep | remove | build | none. */
const layers = computed(() => {
  const roads = [], ramps = [], solids = [];
  const pushBy = (list, s, kind) => (s.t === 'road' ? roads : s.t === 'rampart' ? ramps : solids).push({ ...s, kind });
  if (props.mode === 'now' || !props.plan) {
    for (const s of props.current) pushBy(null, s, 'none');
  } else if (props.mode === 'plan') {
    for (const s of props.plan.structures) pushBy(null, s, 'none');
  } else if (props.diff) {
    for (const s of props.diff.keep) pushBy(null, s, 'keep');
    for (const s of props.diff.build) pushBy(null, s, 'build');
    for (const s of props.diff.remove) pushBy(null, s, 'remove');
  }
  return { roads, ramps, solids };
});
const roads = computed(() => layers.value.roads);
const ramps = computed(() => layers.value.ramps);
const solids = computed(() => layers.value.solids);

// Tile under the cursor: what stands, what's planned, what a rebuild does.
const nowAt = computed(() => {
  const m = new Map();
  for (const s of props.current) { const key = k(s.x, s.y); m.set(key, [...(m.get(key) || []), s.t]); }
  return m;
});
const planAt = computed(() => {
  const m = new Map();
  if (props.plan) for (const s of props.plan.structures) { const key = k(s.x, s.y); m.set(key, [...(m.get(key) || []), s.t]); }
  if (props.plan?.queen) m.set(k(props.plan.queen.x, props.plan.queen.y), ['queen stands here']);
  for (const f of props.plan?.fillers || []) m.set(k(f.x, f.y), ['filler stands here']);
  for (const u of props.plan?.upgrade || []) if (!m.has(k(u.x, u.y))) m.set(k(u.x, u.y), ['upgrader stands here']);
  return m;
});
const removeAt = computed(() => {
  const m = new Map();
  for (const r of props.diff?.remove || []) m.set(`${k(r.x, r.y)}:${r.t}`, r);
  return m;
});

const tile = ref(null);
function hover(e) {
  const box = e.currentTarget.getBoundingClientRect();
  const x = Math.floor(((e.clientX - box.left) / box.width) * 50);
  const y = Math.floor(((e.clientY - box.top) / box.height) * 50);
  if (x < 0 || y < 0 || x > 49 || y > 49) { tile.value = null; return; }
  const t = +props.terrain[y * 50 + x];
  const now = nowAt.value.get(k(x, y)) || [];
  const plan = planAt.value.get(k(x, y)) || [];
  let action = '', actionClass = '';
  const removed = now.map((n) => removeAt.value.get(`${k(x, y)}:${n}`)).filter(Boolean);
  if (removed.length) {
    action = `Removed (${removed[0].phase}): ${removed[0].why}`;
    actionClass = 'text-rose-600';
  } else if (plan.some((p) => !p.includes('stands') && !now.includes(p))) {
    action = 'Built by the rebuild';
    actionClass = 'text-emerald-600';
  } else if (now.length && plan.length) {
    action = 'Kept';
    actionClass = 'text-slate-500';
  }
  tile.value = { x, y, terrain: t & 1 ? 'wall' : t & 2 ? 'swamp' : 'plain', now: now.join(', '), plan: plan.join(', '), action, actionClass };
}

const legend = computed(() => {
  const present = new Set(solids.value.map((s) => s.t));
  const out = [...present].filter((t) => TYPE[t]).map((t) => ({ label: TYPE[t].label, style: { background: TYPE[t].c } }));
  out.push({ label: 'road', style: { background: pal.value.road } });
  out.push({ label: 'rampart', style: { border: `2px solid ${pal.value.rampart}` } });
  if (props.mode === 'changes') {
    out.push({ label: 'removed', style: { border: `2px solid ${pal.value.remove}` } });
    out.push({ label: 'built', style: { border: `2px dashed ${pal.value.build}` } });
    out.push({ label: 'kept (faded)', style: { background: '#94a3b8', opacity: 0.5 } });
  }
  if (props.mode !== 'now' && props.plan) {
    out.push({ label: 'queen', style: { background: '#d946ef', borderRadius: '9999px' } });
    out.push({ label: 'filler', style: { background: '#22d3ee', borderRadius: '9999px' } });
    out.push({ label: 'upgrader', style: { background: '#4ade80', borderRadius: '9999px' } });
  }
  return out;
});
</script>
