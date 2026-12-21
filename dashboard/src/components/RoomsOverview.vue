<template>
  <!-- Every room in one scannable table, worst first: its state and why, its
       controller, its bank and which way it moved, its creeps. Three forms:
         flaggedOnly  the Overview: only the rooms that are not OK
         detailed     the Rooms view: every room, with a column mode,
                      Summary (spawn energy, upgrading, CPU) or Vitals (each
                      vital as a status cell, the old health matrix); its
                      sort lives in the URL
       A row opens the room's drawer. On a phone the rows stack as cards. -->
  <section class="card min-w-0" :aria-labelledby="`${uid}-title`">
    <header class="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 px-5 py-3">
      <h2 :id="`${uid}-title`" class="text-base font-medium text-slate-900">{{ flaggedOnly ? 'Rooms to look at' : title }}</h2>
      <span class="text-xs text-slate-500">{{ tallyText }}</span>

      <div class="ml-auto flex flex-wrap items-center gap-2">
        <!-- Phone cards show one form, so the column mode is for wider screens. -->
        <TabSwitch v-if="detailed" v-model="mode" class="hidden sm:flex" label="Columns" :tabs="MODES" />
        <TabSwitch v-if="!flaggedOnly" v-model="show" label="Rooms shown" :tabs="[{ key: 'all', label: 'All' }, { key: 'flagged', label: 'Needs attention', count: flaggedCount }]" />
        <label v-if="detailed && remoteCount" class="flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 px-2 text-xs text-slate-600">
          <input v-model="withRemotes" type="checkbox" class="size-3 accent-indigo-500" />
          Remotes <span class="text-slate-400">{{ remoteCount }}</span>
        </label>
        <label v-if="!flaggedOnly" class="relative flex h-7 items-center">
          <span class="sr-only">Filter rooms</span>
          <font-awesome-icon :icon="faMagnifyingGlass" class="pointer-events-none absolute left-2 text-2xs text-slate-400" />
          <input
            v-model="query" type="search" placeholder="Filter"
            class="h-full w-36 rounded-md border border-slate-200 bg-white pl-6 pr-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-300 focus:outline-none"
            @keydown.esc="query = ''"
          />
        </label>
        <button v-if="!detailed" type="button" class="btn-ghost h-7 px-2 text-xs" @click="$emit('all')">
          All {{ owned.length }} rooms <font-awesome-icon :icon="faArrowRight" class="text-[9px]" />
        </button>
      </div>
    </header>

    <div v-if="loading" class="flex flex-col gap-3 px-5 py-4" aria-busy="true">
      <div v-for="i in 6" :key="i" class="skeleton h-5 w-full"></div>
    </div>

    <p v-else-if="!rows.length" class="px-5 py-10 text-center text-sm text-slate-500">No owned rooms.</p>

    <div v-else-if="!shown.length" class="flex flex-col items-center gap-1 px-5 py-8 text-center">
      <template v-if="flaggedOnly">
        <p class="flex items-center gap-2 text-sm text-slate-700"><StatusPill level="good" quiet /> All {{ owned.length }} rooms healthy.</p>
      </template>
      <template v-else>
        <p class="text-sm text-slate-700">{{ show === 'flagged' && !query ? 'Every room is healthy.' : `No room matches “${query}”.` }}</p>
        <button type="button" class="mt-1 text-xs font-medium text-slate-500 hover:text-slate-900" @click="query = ''; show = 'all'">Show all rooms</button>
      </template>
    </div>

    <template v-else>
      <!-- Phone: one card per room, the same facts stacked. -->
      <ul class="divide-y divide-slate-200 sm:hidden">
        <li v-for="t in shown" :key="t.room.name">
          <button type="button" class="flex w-full flex-col gap-1 px-4 py-3 text-left active:bg-slate-50" @click="$emit('open', t.room.name)">
            <span class="flex items-center gap-2">
              <span class="font-mono text-xs font-medium text-slate-900">{{ t.room.name }}</span>
              <span v-if="t.room.owned && t.room.rcl" class="font-mono text-2xs text-slate-500">RCL {{ t.room.rcl }}</span>
              <span v-if="!t.room.owned" class="rounded-md border border-slate-200 px-1.5 text-2xs text-slate-500">remote</span>
              <StatusPill :level="t.level" quiet class="ml-auto" />
            </span>
            <span v-if="t.why" class="truncate text-xs text-slate-600">{{ t.why }}</span>
            <span class="flex flex-wrap gap-x-4 gap-y-0.5 text-2xs text-slate-500">
              <span v-if="t.ctl.display">{{ t.ctl.display }}</span>
              <span v-if="t.room.owned">bank {{ fmtCompact(t.stored) }}<template v-if="t.delta !== null"> ({{ fmtSigned(Math.round(t.delta)) }})</template></span>
              <span>{{ t.room.creeps || 0 }} creeps<template v-if="t.missing.length">, <span class="text-rose-600">no {{ t.missing.join(', ') }}</span></template></span>
            </span>
          </button>
        </li>
      </ul>

      <!-- Wider: the table. -->
      <div class="hidden overflow-x-auto sm:block">
        <table class="w-full text-sm" :class="detailed ? 'min-w-[980px]' : 'min-w-[720px]'">
          <thead>
            <tr class="border-b border-slate-200 text-left text-xs text-slate-500">
              <th v-for="c in columns" :key="c.key" scope="col" class="h-9 px-3 font-normal first:pl-5 last:pr-5" :class="c.right ? 'text-right' : c.center ? 'text-center' : ''" :title="c.title || undefined" :aria-sort="sortState.key === c.key ? (sortState.dir === 'asc' ? 'ascending' : 'descending') : undefined">
                <button v-if="c.sort" type="button" class="inline-flex items-center gap-1 hover:text-slate-900" :class="sortState.key === c.key ? 'text-slate-900' : ''" @click="sortBy(c.key)">
                  {{ c.label }}
                  <font-awesome-icon v-if="sortState.key === c.key" :icon="sortState.dir === 'asc' ? faArrowUp : faArrowDown" class="text-[8px]" />
                </button>
                <span v-else>{{ c.label }}</span>
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            <tr
              v-for="t in shown" :key="t.room.name"
              class="group cursor-pointer transition-colors hover:bg-slate-50 focus-within:bg-slate-50"
              @click="$emit('open', t.room.name)"
            >
              <td class="h-11 whitespace-nowrap px-3 pl-5">
                <button type="button" class="flex items-center gap-2 focus:outline-none" :aria-label="`Open ${t.room.name}`" @click.stop="$emit('open', t.room.name)">
                  <span class="font-mono text-xs font-medium text-slate-900">{{ t.room.name }}</span>
                  <span v-if="!t.room.owned" class="rounded-md border border-slate-200 px-1.5 py-px text-2xs text-slate-500">remote</span>
                  <span v-if="t.room.gclFocus" class="text-2xs text-slate-500" title="GCL focus: this room gets the boosts">GCL focus</span>
                  <span v-if="t.rebuilding" class="text-2xs text-slate-500" title="Rebuilding onto its modular plan">rebuilding</span>
                </button>
              </td>
              <!-- State and why, in one column: the reason only when there is one. -->
              <td class="max-w-[340px] px-3">
                <span class="flex min-w-0 items-center gap-2">
                  <StatusPill :level="t.level" quiet />
                  <span v-if="t.why" class="truncate text-slate-600" :title="t.why">{{ t.why }}</span>
                </span>
              </td>

              <!-- Vitals: every vital as a status cell, its value printed. -->
              <template v-if="isVitals">
                <td v-for="c in vitalColumns" :key="c.key" class="px-1.5 py-1.5 text-center">
                  <span
                    v-if="t.vitals?.[c.key]"
                    class="inline-flex h-7 min-w-[3.5rem] items-center justify-center rounded px-1.5 text-xs font-medium"
                    :class="CELL[t.vitals[c.key].status] || CELL.good"
                    :title="`${c.title}: ${t.vitals[c.key].text}${t.vitals[c.key].note ? ` · ${t.vitals[c.key].note}` : ''} · ${STATUS_WORD[t.vitals[c.key].status] || ''}`"
                  >{{ t.vitals[c.key].text }}<span v-if="t.vitals[c.key].status === 'warning' || t.vitals[c.key].status === 'critical'" class="sr-only"> ({{ STATUS_WORD[t.vitals[c.key].status] }})</span></span>
                  <span v-else class="text-slate-300">—</span>
                </td>
              </template>

              <template v-else>
                <td class="whitespace-nowrap px-3">
                  <span v-if="t.room.owned && t.room.rcl" class="flex items-center gap-2">
                    <span class="w-12 shrink-0 font-mono text-xs text-slate-500">RCL {{ t.room.rcl }}</span>
                    <span class="h-1 w-14 shrink-0 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                      <span class="block h-full rounded-full" :class="t.ctl.status === 'warning' ? 'bg-amber-500' : 'bg-slate-400'" :style="{ width: `${Math.min(100, (t.ctl.value / t.ctl.max) * 100)}%` }"></span>
                    </span>
                    <span class="text-slate-700">{{ t.ctl.display }}</span>
                  </span>
                  <span v-else class="text-slate-300">—</span>
                </td>
                <template v-if="detailed">
                  <td class="whitespace-nowrap px-3">
                    <span v-if="t.room.energyCapacity" class="flex items-center gap-2">
                      <span class="h-1 w-12 shrink-0 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                        <span class="block h-full rounded-full" :class="t.fill >= 0.7 ? 'bg-slate-400' : t.fill >= 0.3 ? 'bg-amber-500' : 'bg-rose-500'" :style="{ width: `${t.fill * 100}%` }"></span>
                      </span>
                      <span :class="t.fill < 0.7 ? 'text-amber-700' : 'text-slate-700'">{{ fmtPct(t.fill) }}</span>
                    </span>
                    <span v-else class="text-slate-300">—</span>
                  </td>
                  <td class="whitespace-nowrap px-3 text-right text-slate-700">
                    <span v-if="t.room.upgradePerTick" :title="t.room.boostedWork ? `${t.room.boostedWork}/${t.room.upgradeWork} upgrader WORK boosted` : ''">
                      {{ fmtRate(t.room.upgradePerTick) }}<span v-if="t.room.boostedWork" class="ml-1 text-2xs text-slate-400">boosted</span>
                    </span>
                    <span v-else class="text-slate-300">—</span>
                  </td>
                  <td class="whitespace-nowrap px-3 text-right text-slate-700">{{ t.room.cpuTotal ? fmtFixed(t.room.cpuTotal) : '—' }}</td>
                </template>
                <td class="whitespace-nowrap px-3 text-right">
                  <template v-if="t.room.owned">
                    <span class="text-slate-900">{{ fmtCompact(t.stored) }}</span>
                    <span v-if="t.delta !== null" class="ml-1.5 inline-flex w-14 items-center justify-end gap-0.5 text-xs" :class="t.delta > 0 ? 'text-emerald-600' : t.delta < 0 ? 'text-rose-600' : 'text-slate-400'">
                      <font-awesome-icon :icon="t.delta > 0 ? faArrowUp : t.delta < 0 ? faArrowDown : faMinus" class="text-[8px]" />{{ fmtCompact(Math.round(Math.abs(t.delta))) }}
                    </span>
                  </template>
                  <span v-else class="text-slate-300">—</span>
                </td>
                <td class="whitespace-nowrap px-3 text-right">
                  <span class="text-slate-900">{{ t.room.creeps || 0 }}</span>
                  <span v-if="t.missing.length" class="ml-1.5 text-xs text-rose-600" :title="`Missing: ${t.missing.join(', ')}`">no {{ t.missing.join(', ') }}</span>
                </td>
              </template>

              <td class="w-20 whitespace-nowrap px-3 pr-5 text-right">
                <a
                  v-if="detailed" :href="`https://screeps.com/a/#!/room/${t.room.shard}/${t.room.name}`" target="_blank" rel="noopener"
                  class="reveal mr-2 text-slate-400 hover:text-slate-900"
                  :aria-label="`Open ${t.room.name} in Screeps`" @click.stop
                ><font-awesome-icon :icon="faArrowUpRightFromSquare" class="text-2xs" /></a>
                <span class="reveal text-xs font-medium text-slate-400" aria-hidden="true">Open <font-awesome-icon :icon="faArrowRight" class="text-[9px]" /></span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue';
import { faArrowRight, faArrowUp, faArrowDown, faMinus, faMagnifyingGlass, faArrowUpRightFromSquare } from '@fortawesome/free-solid-svg-icons';
import StatusPill from './StatusPill.vue';
import TabSwitch from './TabSwitch.vue';
import { fmtCompact, fmtDuration, fmtFixed, fmtPct, fmtRate, fmtSigned } from '../lib/format.js';
import { storedEnergy, bankDelta, upgradeStats, progressEta, atCap, RCL8_CAP } from '../lib/derive.js';
import { roomHealth, LEVEL_RANK, STATUS_WORD } from '../lib/health.js';
import { roomVitals, vitalCols, medianRoomCpu } from '../lib/roomVitals.js';
import { roleChips } from '../lib/roles.js';
import { usePref } from '../lib/prefs.js';

const props = defineProps({
  rooms: { type: Array, default: () => [] },
  roomSeries: { type: Object, default: () => ({}) },
  // Unusual movements by room: { W1N1: { text, short, bad } }
  flags: { type: Object, default: () => ({}) },
  // Ledger per room ({ W1N1: { harvest } }), for the Harvest vital.
  ledger: { type: Object, default: () => ({}) },
  loading: { type: Boolean, default: false },
  // The Rooms view's form: column modes, remotes, game links.
  detailed: { type: Boolean, default: false },
  // The Overview's form: only rooms that are not OK.
  flaggedOnly: { type: Boolean, default: false },
  title: { type: String, default: 'Rooms' },
  // The sort, when the parent keeps it (the URL): { key, dir } or null.
  sort: { type: Object, default: null },
});
const emit = defineEmits(['open', 'all', 'update:sort']);

const uid = `rooms-${Math.random().toString(36).slice(2, 8)}`;
const MODES = [{ key: 'summary', label: 'Summary' }, { key: 'vitals', label: 'Vitals' }];
// Judged vitals take the room's own states; context measures print plain.
const CELL = {
  none: 'text-slate-600',
  good: 'bg-slate-500/[0.08] text-slate-700',
  warning: 'bg-amber-500/30 text-amber-800',
  critical: 'bg-rose-500/90 text-snow',
};

const mode = usePref('rooms.table.mode', 'summary');
const isVitals = computed(() => props.detailed && mode.value === 'vitals');
const show = usePref(props.detailed ? 'rooms.table.show' : 'overview.rooms.show', 'all');
const withRemotes = usePref('rooms.table.remotes', false);
const query = ref('');

const owned = computed(() => props.rooms.filter((r) => r.owned));
const remoteCount = computed(() => props.rooms.length - owned.value.length);
const listed = computed(() => (props.detailed && withRemotes.value ? props.rooms : owned.value));
const vitalColumns = computed(() => vitalCols(props.rooms));
const medianCpu = computed(() => medianRoomCpu(props.rooms));

const columns = computed(() => [
  { key: 'name', label: 'Room', sort: true },
  { key: 'status', label: 'Status', sort: true },
  ...(isVitals.value
    ? vitalColumns.value.map((c) => ({ key: `v:${c.key}`, label: c.label, title: c.title, sort: true, center: true }))
    : [
      { key: 'ctl', label: 'Controller', sort: true },
      ...(props.detailed ? [
        { key: 'fill', label: 'Spawn energy', sort: true },
        { key: 'upgrade', label: 'Upgrade', sort: true, right: true },
        { key: 'cpu', label: 'CPU', sort: true, right: true },
      ] : []),
      { key: 'stored', label: 'Bank', sort: true, right: true },
      { key: 'creeps', label: 'Creeps', sort: true, right: true },
    ]),
  { key: 'open', label: '' },
]);

function controller(r) {
  if (!r.owned || !r.rcl) return { value: 0, max: 1, display: '', status: 'neutral', sort: 0 };
  if (r.rcl >= 8) {
    // The rate it holds over the last few points: one frame reads 0 whenever
    // an upgrader is being replaced.
    const rate = upgradeStats(r, props.roomSeries[r.name]).recent;
    return { value: rate, max: RCL8_CAP, display: `${rate.toFixed(rate % 1 ? 1 : 0)}/${RCL8_CAP} a tick`, status: atCap(rate) ? 'good' : 'warning', sort: 8 + rate / RCL8_CAP };
  }
  const pct = r.controllerProgressTotal ? Math.min(1, r.controllerProgress / r.controllerProgressTotal) : 0;
  // The detailed table adds when the room levels at its present rate.
  const eta = props.detailed ? progressEta(props.roomSeries[r.name], { progress: 'controller_progress', total: 'controller_progress_total', level: 'rcl' }) : null;
  return {
    value: pct, max: 1, status: 'neutral', sort: r.rcl + pct,
    display: `${fmtPct(pct)} to ${r.rcl + 1}${eta?.msLeft ? ` · ${fmtDuration(eta.msLeft)}` : ''}`,
  };
}

const rows = computed(() => listed.value.map((room) => {
  const h = roomHealth(room, props.roomSeries[room.name]);
  const flag = props.flags[room.name];
  return {
    room,
    level: h.level,
    reasons: h.reasons,
    why: h.reasons.length
      ? `${h.reasons[0].text}${h.reasons.length > 1 ? ` +${h.reasons.length - 1}` : ''}`
      : flag ? `unusual: ${flag.short}` : '',
    stored: storedEnergy(room),
    delta: room.owned ? bankDelta(props.roomSeries[room.name]) : null,
    fill: room.energyCapacity ? Math.min(1, room.energy / room.energyCapacity) : 0,
    missing: room.owned ? roleChips(room).filter((c) => c.missing).map((c) => c.label.toLowerCase()) : [],
    ctl: controller(room),
    rebuilding: ['staging', 'deconstructing', 'rebuilding'].includes(room.layout?.stage),
    vitals: isVitals.value && room.owned ? roomVitals(room, { series: props.roomSeries[room.name], ledger: props.ledger, medianCpu: medianCpu.value }).cells : null,
  };
}));

const flaggedCount = computed(() => rows.value.filter((t) => t.level !== 'good').length);
const tallyText = computed(() => {
  const n = owned.value.length;
  if (!n) return '';
  const act = rows.value.filter((t) => t.level === 'critical').length;
  const watch = rows.value.filter((t) => t.level === 'warning').length;
  return [props.flaggedOnly ? `of ${n} owned` : `${n} owned`, act ? `${act} act` : null, watch ? `${watch} watch` : null].filter(Boolean).join(' · ');
});

// ── sorting: the parent's (URL) when it keeps one, else local ─────────────
const localSort = ref({ key: 'status', dir: 'desc' });
const sortState = computed(() => {
  const s = props.sort || localSort.value;
  return columns.value.some((c) => c.key === s.key && c.sort) ? s : { key: 'status', dir: 'desc' };
});
function sortBy(key) {
  const cur = sortState.value;
  const next = cur.key === key ? { key, dir: cur.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' ? 'asc' : 'desc' };
  if (props.detailed) emit('update:sort', next);
  else localSort.value = next;
}

const RANK = { none: 0, good: 0, warning: 1, critical: 2 };
const SORTERS = {
  name: (t) => t.room.name,
  status: (t) => LEVEL_RANK[t.level] * 100 + t.reasons.length + (t.why ? 0.5 : 0),
  ctl: (t) => t.ctl.sort,
  fill: (t) => t.fill,
  upgrade: (t) => t.room.upgradePerTick || 0,
  cpu: (t) => t.room.cpuTotal || 0,
  stored: (t) => t.stored,
  creeps: (t) => t.room.creeps || 0,
};
// A vital sorts by its state first, then its value.
const sorterFor = (key) => (key.startsWith('v:')
  ? (t) => { const c = t.vitals?.[key.slice(2)]; return c ? RANK[c.status] * 1e12 + (Number(c.v) || 0) : -1; }
  : SORTERS[key] || SORTERS.status);

const shown = computed(() => {
  const q = query.value.trim().toLowerCase();
  const fn = sorterFor(sortState.value.key);
  const dir = sortState.value.dir === 'asc' ? 1 : -1;
  const onlyFlagged = props.flaggedOnly || show.value === 'flagged';
  return rows.value
    .filter((t) => !onlyFlagged || t.level !== 'good')
    .filter((t) => !q || `${t.room.name} ${t.why} ${t.room.policy || ''}`.toLowerCase().includes(q))
    .sort((a, b) => {
      const x = fn(a); const y = fn(b);
      if (x < y) return -dir;
      if (x > y) return dir;
      return a.room.name.localeCompare(b.room.name);
    });
});
</script>
