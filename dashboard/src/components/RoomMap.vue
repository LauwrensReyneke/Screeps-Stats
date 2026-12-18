<template>
  <!-- The colony on the world grid: owned rooms coloured by what is chosen,
       remotes, the next claim and rooms with hostiles around them. -->
  <Panel title="Map" :icon="faMap" :subtitle="legend">
    <template #actions>
      <TabSwitch v-model="by" :tabs="MODES.map((m) => ({ key: m.key, label: m.label }))" />
    </template>
    <p v-if="!grid.cells.length" class="py-6 text-center text-sm text-slate-400">No rooms to place.</p>
    <div v-else class="-mx-1 overflow-x-auto px-1">
      <div class="mx-auto grid gap-1.5" :style="{ gridTemplateColumns: `repeat(${cols}, 6.25rem)`, width: 'max-content' }">
        <template v-for="c in cells" :key="c.name">
          <button
            v-if="c.cell" type="button"
            class="relative flex h-[4.5rem] flex-col justify-between rounded-lg p-1.5 text-left transition-transform hover:scale-[1.04] focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            :class="c.cls" :style="c.style" :title="c.title"
            @click="c.cell.room ? $emit('open', c.name) : null"
          >
            <span class="flex items-center justify-between gap-1">
              <span class="text-[11px] font-extrabold leading-none">{{ c.name }}</span>
              <span class="flex gap-0.5 text-[9px]">
                <font-awesome-icon v-for="(ic, i) in c.icons" :key="i" :icon="ic.icon" :class="ic.cls" :title="ic.title" />
              </span>
            </span>
            <span class="text-[10px] font-bold leading-tight">{{ c.line1 }}</span>
            <span class="truncate text-[10px] leading-tight opacity-80">{{ c.line2 }}</span>
          </button>
          <div v-else class="flex h-[4.5rem] items-end rounded-lg bg-slate-50 p-1.5">
            <span class="text-[9px] font-medium text-slate-300">{{ c.name }}</span>
          </div>
        </template>
      </div>
    </div>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faMap, faCrosshairs, faFlag, faSeedling, faRoute, faRulerCombined, faPause } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import TabSwitch from './TabSwitch.vue';
import { mapCells, roomAt } from '../lib/map.js';
import { roomHealth, STATUS_WORD } from '../lib/health.js';
import { storedEnergy, upgradeStats } from '../lib/derive.js';
import { spawnBusy } from '../lib/activity.js';
import { fmtCompact } from '../lib/format.js';
import { usePref } from '../lib/prefs.js';

const props = defineProps({
  rooms: { type: Array, default: () => [] },
  roomSeries: { type: Object, default: () => ({}) },
  remote: { type: Object, default: () => ({}) },
  expansion: { type: Object, default: null },
});
defineEmits(['open']);

const MODES = [
  { key: 'health', label: 'Health', legend: 'owned rooms by state: green OK, amber watch, red act' },
  { key: 'bank', label: 'Bank', legend: 'storage + terminal energy, darker is more' },
  { key: 'upgrade', label: 'Upgrading', legend: 'RCL8: upgrade rate held against the 15 cap; below: progress to the next level' },
  { key: 'spawn', label: 'Spawns', legend: 'share of spawn time spent spawning over the range' },
];
const by = usePref('mapColor', 'health');
const mode = computed(() => MODES.find((m) => m.key === by.value) || MODES[0]);
const legend = computed(() => `${mode.value.legend}; dashed: remotes and the next claim`);

const grid = computed(() => mapCells({ rooms: props.rooms, remote: props.remote, expansion: props.expansion }));
const cols = computed(() => grid.value.maxX - grid.value.minX + 1);

const tint = (hue, a) => `rgb(var(--c-${hue}-500) / ${a.toFixed(2)})`;
const STATUS_TINT = { good: ['emerald', 0.28], warning: ['amber', 0.6], critical: ['rose', 0.8] };

const maxBank = computed(() => Math.max(1, ...props.rooms.filter((r) => r.owned).map(storedEnergy)));

// Colour and lines for an owned room under the chosen mode: [hue, alpha, line1].
function measure(r) {
  if (by.value === 'bank') {
    const v = storedEnergy(r);
    return ['indigo', 0.1 + 0.8 * Math.sqrt(v / maxBank.value), fmtCompact(v)];
  }
  if (by.value === 'upgrade') {
    if (r.rcl >= 8) {
      const v = upgradeStats(r, props.roomSeries[r.name]).recent;
      return ['violet', 0.1 + 0.8 * Math.min(1, v / 15), `${v.toFixed(0)}/15 a tick`];
    }
    const share = r.controllerProgressTotal ? r.controllerProgress / r.controllerProgressTotal : 0;
    return ['violet', 0.1 + 0.8 * share, `${Math.round(share * 100)}% to RCL${r.rcl + 1}`];
  }
  if (by.value === 'spawn') {
    const v = spawnBusy(r, props.roomSeries[r.name]);
    if (v === null) return ['slate', 0.12, 'spawns: no data'];
    return [v >= 0.85 ? 'rose' : 'amber', 0.1 + 0.8 * v, `spawns ${Math.round(v * 100)}% busy`];
  }
  const h = roomHealth(r);
  const [hue, a] = STATUS_TINT[h.level] || STATUS_TINT.good;
  return [hue, a, h.level === 'good' ? STATUS_WORD.good : (h.reasons[0]?.text || STATUS_WORD[h.level])];
}

function owned(cell) {
  const r = cell.room;
  const [hue, a, line] = measure(r);
  const icons = [];
  if (r.hostiles) icons.push({ icon: faCrosshairs, cls: 'text-rose-600', title: `${r.hostiles} hostile${r.hostiles === 1 ? '' : 's'}` });
  if (cell.colony) icons.push({ icon: faSeedling, cls: 'text-emerald-700', title: 'young colony' });
  if (r.layout && !['idle', 'verified'].includes(r.layout.stage)) icons.push({ icon: faRulerCombined, cls: 'text-indigo-700', title: `rebuild: ${r.layout.stage}` });
  return {
    cls: a > 0.55 ? 'text-snow' : 'text-slate-900',
    style: { backgroundColor: tint(hue, a) },
    line1: `RCL${r.rcl} · ${r.creeps} creeps`,
    line2: line,
    icons,
    title: `${r.name}: RCL${r.rcl}, ${line}`,
  };
}

const cells = computed(() => {
  const g = grid.value;
  const byName = new Map(g.cells.map((c) => [c.name, c]));
  const out = [];
  for (let y = g.minY; y <= g.maxY; y++) {
    for (let x = g.minX; x <= g.maxX; x++) {
      const name = roomAt(x, y);
      const cell = byName.get(name);
      if (!cell) { out.push({ name, cell: null }); continue; }
      if (cell.kind === 'owned') { out.push({ name, cell, ...owned(cell) }); continue; }
      const hostile = cell.room?.hostiles > 0;
      const base = { name, cell, style: {}, icons: [] };
      if (cell.kind === 'remote') {
        out.push({
          ...base, cls: `border-2 border-dashed ${cell.active ? 'border-teal-500 bg-teal-50 text-teal-900' : 'border-slate-300 bg-white text-slate-500'}`,
          line1: `remote of ${cell.home || '?'}`, line2: cell.active ? 'mining' : `paused${cell.op?.pausedFor ? ` ${fmtCompact(cell.op.pausedFor)} ticks` : ''}`,
          icons: [{ icon: cell.active ? faRoute : faPause, cls: '', title: cell.active ? 'active' : 'paused' }, ...(hostile ? [{ icon: faCrosshairs, cls: 'text-rose-600', title: 'hostiles' }] : [])],
          title: `${name}: remote mining for ${cell.home}${cell.active ? '' : ' (paused)'}`,
        });
      } else if (cell.kind === 'target' || cell.kind === 'colony') {
        out.push({
          ...base, cls: 'border-2 border-dashed border-indigo-400 bg-indigo-50 text-indigo-900',
          line1: cell.kind === 'target' ? 'next claim' : 'claiming', line2: '', icons: [{ icon: faFlag, cls: '', title: 'expansion' }],
          title: `${name}: ${cell.kind === 'target' ? 'the next room to claim' : 'being claimed'}`,
        });
      } else {
        out.push({
          ...base, cls: `border ${hostile ? 'border-rose-400 bg-rose-50 text-rose-900' : 'border-slate-200 bg-white text-slate-600'}`,
          line1: hostile ? `${cell.room.hostiles} hostile${cell.room.hostiles === 1 ? '' : 's'}` : 'in view', line2: '',
          icons: hostile ? [{ icon: faCrosshairs, cls: 'text-rose-600', title: 'hostiles' }] : [], title: name,
        });
      }
    }
  }
  return out;
});
</script>
