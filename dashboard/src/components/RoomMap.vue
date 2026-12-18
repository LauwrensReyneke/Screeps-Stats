<template>
  <!-- The colony on the world grid, drawn for what only a map shows: where the
       rooms sit, which remote feeds which room, who sends couriers to the young
       colony, where the next claim is and where hostiles are. Owned rooms are
       coloured by the chosen measure; beside the map, the rooms that need you
       and the links between rooms, in words. -->
  <Panel title="Map" :icon="faMap" :subtitle="mode.legend">
    <template #actions>
      <TabSwitch v-model="by" :tabs="MODES.map((m) => ({ key: m.key, label: m.label }))" />
    </template>

    <p v-if="!grid.cells.length" class="py-6 text-center text-[13px] text-slate-400">No rooms to place.</p>

    <div v-else class="grid grid-cols-1 items-start gap-6 lg:grid-cols-[auto_minmax(0,1fr)]">
      <!-- The grid -->
      <figure class="min-w-0">
        <div class="overflow-x-auto">
          <svg
            :viewBox="`0 0 ${W} ${H}`" :width="W" :height="H" class="block max-w-none"
            role="group" :aria-label="`Map of ${cells.filter((c) => c.owned).length} owned rooms, coloured by ${mode.label.toLowerCase()}`"
          >
            <defs>
              <marker id="map-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L8,4 L0,8 z" class="fill-slate-400" />
              </marker>
              <marker id="map-arrow-accent" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L8,4 L0,8 z" class="fill-indigo-500" />
              </marker>
            </defs>

            <!-- Cells -->
            <g v-for="c in cells" :key="c.name" :transform="`translate(${c.px},${c.py})`">
              <!-- unknown: a faint placeholder, no label -->
              <rect v-if="c.kind === 'empty'" :width="C" :height="C" rx="6" class="fill-slate-50" />

              <!-- owned: filled by the chosen measure; click for the room -->
              <g
                v-else-if="c.owned" class="cursor-pointer outline-none" role="button" tabindex="0"
                :aria-label="c.title" @click="$emit('open', c.name)" @keydown.enter.prevent="$emit('open', c.name)" @keydown.space.prevent="$emit('open', c.name)"
              >
                <title>{{ c.title }}</title>
                <rect :width="C" :height="C" rx="6" :style="{ fill: c.fill }" class="transition-[stroke] hover:stroke-slate-400" stroke-width="1.5" stroke="transparent" />
                <rect v-if="c.hostile" :x="1" :y="1" :width="C - 2" :height="C - 2" rx="5" fill="none" class="stroke-rose-500" stroke-width="2" />
                <text x="7" y="15" class="font-mono" :class="c.ink" style="font-size: 10px; font-weight: 500">{{ c.name }}</text>
                <text x="7" :y="C - 9" :class="c.ink" style="font-size: 13px; font-weight: 600">{{ c.value }}</text>
                <!-- state glyph for Watch / Act, never colour alone -->
                <text v-if="c.glyph" :x="C - 7" :y="C - 9" text-anchor="end" :class="c.glyphInk" style="font-size: 11px; font-weight: 700">{{ c.glyph }}</text>
              </g>

              <!-- remote / next claim / seen: an outline, not a fill -->
              <g v-else>
                <title>{{ c.title }}</title>
                <rect
                  :x="0.75" :y="0.75" :width="C - 1.5" :height="C - 1.5" rx="6" class="fill-white" :class="c.stroke"
                  stroke-width="1.5" :stroke-dasharray="c.dashed ? '4 3' : null"
                />
                <text x="7" y="15" class="font-mono" :class="c.ink" style="font-size: 10px">{{ c.name }}</text>
                <text x="7" :y="C - 9" :class="c.ink" style="font-size: 11px">{{ c.value }}</text>
              </g>
            </g>

            <!-- Links on top: remote → home, sponsor → young colony -->
            <line
              v-for="l in links" :key="l.key" v-bind="l.xy"
              :class="l.accent ? 'stroke-indigo-500' : 'stroke-slate-400'" stroke-width="1.5"
              :stroke-dasharray="l.dashed ? '3 3' : null" :marker-end="l.accent ? 'url(#map-arrow-accent)' : 'url(#map-arrow)'"
            ><title>{{ l.text }}</title></line>
          </svg>
        </div>

        <!-- Key for the chosen measure -->
        <figcaption class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
          <template v-if="by === 'health'">
            <span class="inline-flex items-center gap-1.5"><span class="size-2.5 rounded-sm" :style="{ background: tint('slate', 0.12) }"></span>OK</span>
            <span class="inline-flex items-center gap-1.5"><span class="size-2.5 rounded-sm" :style="{ background: tint('amber', 0.45) }"></span>▲ Watch</span>
            <span class="inline-flex items-center gap-1.5"><span class="size-2.5 rounded-sm" :style="{ background: tint('rose', 0.8) }"></span>! Act</span>
          </template>
          <template v-else>
            <span>{{ scale.low }}</span>
            <span class="h-2 w-24 rounded-full" :style="{ background: `linear-gradient(90deg, ${tint('indigo', 0.1)}, ${tint('indigo', 0.9)})` }"></span>
            <span>{{ scale.high }}</span>
          </template>
          <span class="inline-flex items-center gap-1.5"><span class="size-2.5 rounded-sm border border-dashed border-slate-400"></span>remote</span>
          <span class="inline-flex items-center gap-1.5"><span class="size-2.5 rounded-sm border border-dashed border-indigo-500"></span>next claim</span>
          <span class="inline-flex items-center gap-1.5"><span class="size-2.5 rounded-sm border-2 border-rose-500"></span>hostiles</span>
        </figcaption>
      </figure>

      <!-- What the map says, in words -->
      <div class="flex min-w-0 max-w-2xl flex-col gap-5">
        <section>
          <h3 class="text-[12px] text-slate-500">Needs you</h3>
          <p v-if="!attention.length" class="mt-1.5 flex items-center gap-2 text-[13px] text-slate-600">
            <StatusPill level="good" quiet /> every owned room healthy
          </p>
          <ul v-else class="mt-1.5 divide-y divide-slate-200">
            <li v-for="a in attention" :key="a.name">
              <button type="button" class="flex w-full items-center gap-2.5 py-2 text-left hover:bg-slate-50" @click="$emit('open', a.name)">
                <StatusPill :level="a.level" class="w-[54px]" />
                <span class="font-mono text-[12.5px] font-medium text-slate-900">{{ a.name }}</span>
                <span class="min-w-0 truncate text-[13px] text-slate-600">{{ a.why }}</span>
              </button>
            </li>
          </ul>
        </section>

        <section v-if="linkList.length">
          <h3 class="text-[12px] text-slate-500">Between rooms</h3>
          <ul class="mt-1.5 space-y-1.5 text-[13px] text-slate-700">
            <li v-for="l in linkList" :key="l.key" class="flex items-baseline gap-2">
              <span class="mt-[3px] h-px w-4 shrink-0 self-center" :class="l.accent ? 'bg-indigo-500' : 'bg-slate-400'"></span>
              <span><span class="font-mono text-[12.5px]">{{ l.from }}</span> → <span class="font-mono text-[12.5px]">{{ l.to }}</span>: {{ l.what }}</span>
            </li>
          </ul>
        </section>

        <section v-if="by !== 'health' && ranked.length">
          <h3 class="text-[12px] text-slate-500">{{ mode.label }}, {{ mode.order }}</h3>
          <ol class="mt-1.5 space-y-1">
            <li v-for="r in ranked" :key="r.name" class="grid grid-cols-[4.5rem_1fr_4.5rem] items-center gap-2 text-[12px]">
              <button type="button" class="text-left font-mono text-slate-900 hover:text-slate-600" @click="$emit('open', r.name)">{{ r.name }}</button>
              <span class="h-1.5 overflow-hidden rounded-full bg-slate-100"><span class="block h-full rounded-full" :class="r.warn ? 'bg-amber-500' : 'bg-indigo-500'" :style="{ width: `${Math.max(2, (r.lin ?? r.t) * 100)}%` }"></span></span>
              <span class="text-right text-slate-700">{{ r.value }}</span>
            </li>
          </ol>
        </section>
      </div>
    </div>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faMap } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import TabSwitch from './TabSwitch.vue';
import StatusPill from './StatusPill.vue';
import { mapCells, roomAt } from '../lib/map.js';
import { roomHealth } from '../lib/health.js';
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
  { key: 'health', label: 'Health', legend: 'Owned rooms by state; arrows: remotes and couriers', order: '' },
  { key: 'bank', label: 'Bank', legend: 'Storage + terminal energy, darker is more', order: 'most first' },
  { key: 'upgrade', label: 'Upgrading', legend: 'RCL8: upgrade rate against the 15 cap; below RCL8: progress to the next level', order: 'least first' },
  { key: 'spawn', label: 'Spawns', legend: 'Share of spawn time spent spawning over the range; amber at 85% and over', order: 'busiest first' },
];
const by = usePref('mapColor', 'health');
const mode = computed(() => MODES.find((m) => m.key === by.value) || MODES[0]);

// Cell size and gap, in px: the gap is wide enough for a link arrow to read.
const C = 58;
const G = 14;

const grid = computed(() => mapCells({ rooms: props.rooms, remote: props.remote, expansion: props.expansion }));
const cols = computed(() => grid.value.maxX - grid.value.minX + 1);
const rowsN = computed(() => grid.value.maxY - grid.value.minY + 1);
const W = computed(() => cols.value * (C + G) - G);
const H = computed(() => rowsN.value * (C + G) - G);

const tint = (hue, a) => `rgb(var(--c-${hue}-500) / ${a.toFixed(2)})`;
const maxBank = computed(() => Math.max(1, ...props.rooms.filter((r) => r.owned).map(storedEnergy)));

// The chosen measure for an owned room: t (0-1, the fill strength), the
// figure printed in the cell, and whether it is a limit (amber).
function measure(r) {
  if (by.value === 'bank') {
    const v = storedEnergy(r);
    // Fill on a square-root scale (small banks stay visible); the ranked bar
    // beside the map is linear (lin), as a bar length must be.
    return { t: Math.sqrt(v / maxBank.value), lin: v / maxBank.value, value: fmtCompact(v), sort: v };
  }
  if (by.value === 'upgrade') {
    if (r.rcl >= 8) {
      const v = upgradeStats(r, props.roomSeries[r.name]).recent;
      return { t: Math.min(1, v / 15), value: `${v.toFixed(0)}/15`, sort: v / 15, warn: v < 14 };
    }
    const share = r.controllerProgressTotal ? r.controllerProgress / r.controllerProgressTotal : 0;
    return { t: share, value: `${Math.round(share * 100)}%`, sort: share };
  }
  if (by.value === 'spawn') {
    const v = spawnBusy(r, props.roomSeries[r.name]);
    if (v === null) return { t: 0, value: '—', sort: -1 };
    return { t: v, value: `${Math.round(v * 100)}%`, sort: v, warn: v >= 0.85 };
  }
  // Health: the level, kept short so the state glyph fits beside it.
  return { t: 0, value: `RCL${r.rcl}`, sort: 0 };
}

const HEALTH = {
  good: { fill: tint('slate', 0.12), glyph: '', glyphInk: '' },
  warning: { fill: tint('amber', 0.45), glyph: '▲', glyphInk: 'fill-amber-800' },
  critical: { fill: tint('rose', 0.8), glyph: '!', glyphInk: 'fill-snow' },
};

const cells = computed(() => {
  const g = grid.value;
  const byName = new Map(g.cells.map((c) => [c.name, c]));
  const out = [];
  for (let y = g.minY; y <= g.maxY; y++) {
    for (let x = g.minX; x <= g.maxX; x++) {
      const name = roomAt(x, y);
      const px = (x - g.minX) * (C + G);
      const py = (y - g.minY) * (C + G);
      const cell = byName.get(name);
      if (!cell) { out.push({ name, px, py, kind: 'empty' }); continue; }
      const r = cell.room;
      const hostile = (r?.hostiles || 0) > 0;
      if (cell.kind === 'owned') {
        const h = roomHealth(r);
        const m = measure(r);
        const health = by.value === 'health';
        const fill = health ? HEALTH[h.level].fill : m.warn ? tint('amber', 0.2 + 0.6 * m.t) : tint('indigo', 0.1 + 0.8 * m.t);
        const strong = health ? h.level === 'critical' : m.t > 0.6;
        out.push({
          name, px, py, kind: 'owned', owned: true, hostile, fill, value: m.value,
          ink: strong ? 'fill-snow' : 'fill-slate-900',
          glyph: HEALTH[h.level].glyph, glyphInk: strong ? 'fill-snow' : HEALTH[h.level].glyphInk,
          title: `${name}: RCL${r.rcl}, ${r.creeps} creeps · ${h.reasons.length ? h.reasons.map((x) => x.text).join(', ') : 'OK'}${health ? '' : ` · ${mode.value.label.toLowerCase()} ${m.value}`}`,
        });
        continue;
      }
      if (cell.kind === 'remote') {
        out.push({
          name, px, py, kind: 'remote', hostile, dashed: true,
          stroke: hostile ? 'stroke-rose-500' : 'stroke-slate-400', ink: cell.active ? 'fill-slate-700' : 'fill-slate-400',
          value: cell.active ? 'remote' : 'paused',
          title: `${name}: remote mining for ${cell.home}${cell.active ? '' : ` (paused${cell.op?.pausedFor ? `, ${fmtCompact(cell.op.pausedFor)} ticks left` : ''})`}`,
        });
      } else if (cell.kind === 'target' || cell.kind === 'colony') {
        out.push({
          name, px, py, kind: cell.kind, dashed: true, stroke: 'stroke-indigo-500', ink: 'fill-indigo-700',
          value: cell.kind === 'target' ? 'claim' : 'claiming',
          title: `${name}: ${cell.kind === 'target' ? 'the next room to claim' : 'being claimed'}`,
        });
      } else {
        out.push({
          name, px, py, kind: 'seen', hostile, dashed: false,
          stroke: hostile ? 'stroke-rose-500' : 'stroke-slate-200', ink: hostile ? 'fill-rose-700' : 'fill-slate-400',
          value: hostile ? `${r.hostiles} hostile${r.hostiles === 1 ? '' : 's'}` : '',
          title: hostile ? `${name}: ${r.hostiles} hostiles` : `${name}: in view`,
        });
      }
    }
  }
  return out;
});

// Centre of a room's cell, and an edge point toward another cell.
const centre = (name) => {
  const c = cells.value.find((x) => x.name === name);
  return c ? { x: c.px + C / 2, y: c.py + C / 2 } : null;
};
function edgeLine(from, to) {
  const a = centre(from);
  const b = centre(to);
  if (!a || !b) return null;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  // Start and stop just outside each cell, so the line shows in the gap.
  const off = C / 2 - 4;
  return { x1: a.x + (dx / len) * off, y1: a.y + (dy / len) * off, x2: b.x - (dx / len) * (off - 2), y2: b.y - (dy / len) * (off - 2) };
}

const linkList = computed(() => {
  const out = [];
  for (const [name, o] of Object.entries(props.remote || {})) {
    if (!o.home) continue;
    out.push({
      key: `r-${name}`, from: name, to: o.home, accent: false, dashed: o.active === false,
      what: o.active === false ? `remote, paused${o.pausedFor ? ` ${fmtCompact(o.pausedFor)} ticks` : ''}` : `remote, ${o.epc ?? '?'} net energy/CPU`,
    });
  }
  for (const c of props.expansion?.colonies || []) {
    if (!c.sponsor || c.terminal) continue;
    out.push({ key: `c-${c.room}`, from: c.sponsor, to: c.room, accent: true, dashed: false, what: `${c.couriers || 0} courier${c.couriers === 1 ? '' : 's'} to the young colony` });
  }
  return out;
});
const links = computed(() => linkList.value
  .map((l) => ({ ...l, xy: edgeLine(l.from, l.to), text: `${l.from} → ${l.to}: ${l.what}` }))
  .filter((l) => l.xy));

// Owned rooms that are not OK, worst first.
const RANK = { critical: 0, warning: 1 };
const attention = computed(() => props.rooms.filter((r) => r.owned)
  .map((r) => ({ name: r.name, h: roomHealth(r) }))
  .filter((x) => x.h.level !== 'good')
  .sort((a, b) => RANK[a.h.level] - RANK[b.h.level] || a.name.localeCompare(b.name))
  .map((x) => ({ name: x.name, level: x.h.level, why: x.h.reasons.map((r) => r.text).join(', ') })));

// The chosen measure, ranked, beside the map (the cells show it; this orders it).
const ranked = computed(() => {
  const list = props.rooms.filter((r) => r.owned).map((r) => ({ name: r.name, ...measure(r) })).filter((r) => r.sort >= 0);
  const asc = by.value === 'upgrade';
  return list.sort((a, b) => (asc ? a.sort - b.sort : b.sort - a.sort)).slice(0, 8);
});
const scale = computed(() => ({
  bank: { low: '0', high: fmtCompact(maxBank.value) },
  upgrade: { low: '0', high: 'at the cap' },
  spawn: { low: 'idle', high: 'always spawning' },
}[by.value] || { low: '', high: '' }));
</script>
