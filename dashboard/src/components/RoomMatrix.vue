<template>
  <!-- Every room against every vital, worst room first: where the trouble is,
       and what kind. Each cell prints its value and is coloured by its state. -->
  <Panel title="Room health matrix" :icon="faTableCellsLarge" subtitle="each room against each vital, worst first; select a room for its detail">
    <template #info>
      <b>Spawn</b>: extensions and spawns filled (under 30% Act, under 70% Watch). <b>Bank</b>: storage and terminal
      (starved Act, deficit Watch). <b>Trend</b>: bank change over the range (falling by more than a tenth Watch).
      <b>Controller</b>: at RCL8 the upgrade rate against the 15 cap (none Act, under the cap Watch); below, progress to
      the next level. <b>Harvest</b>: what the sources gave against their capacity (needs bot ECO-37). <b>Towers</b>:
      energy per tower (under 500 Watch, Act under attack). <b>CPU</b>: the room's CPU (over twice the median Watch).
      <b>Threat</b>: hostiles.
    </template>
    <div class="-mx-1 overflow-x-auto px-1">
      <div class="min-w-[640px]">
        <Heatmap
          label="Room health matrix" scale="status" show-values cell-height="30px" label-width="6.5rem" alt="list" pref-key="roomMatrix"
          :rows="rowsOut" :cols="cols" :values="values" @row="$emit('open', $event)"
        />
      </div>
    </div>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faTableCellsLarge } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import Heatmap from './Heatmap.vue';
import { fmtCompact, fmtSigned } from '../lib/format.js';
import { storedEnergy, isStarved, towerFill, upgradeStats, GAP_WARN, TOWERS_READY } from '../lib/derive.js';
import { roomHealth, LEVEL_RANK, STATUS_WORD } from '../lib/health.js';

const props = defineProps({
  rooms: { type: Array, default: () => [] },
  roomSeries: { type: Object, default: () => ({}) },
  // Ledger per room: { W1N1: { harvest, ... } }
  ledger: { type: Object, default: () => ({}) },
});
defineEmits(['open']);

const owned = computed(() => props.rooms.filter((r) => r.owned)
  .map((r) => ({ r, h: roomHealth(r) }))
  .sort((a, b) => LEVEL_RANK[b.h.level] - LEVEL_RANK[a.h.level] || b.h.reasons.length - a.h.reasons.length || a.r.name.localeCompare(b.r.name)));

const hasCap = computed(() => props.rooms.some((r) => r.owned && r.harvestCap));
const cols = computed(() => [
  { key: 'health', label: 'Health' },
  { key: 'spawn', label: 'Spawn', title: 'Spawn energy filled' },
  { key: 'bank', label: 'Bank', title: 'Storage + terminal energy' },
  { key: 'trend', label: 'Trend', title: 'Bank change over the range' },
  { key: 'ctl', label: 'Controller', title: 'Upgrade rate (RCL8) or progress to the next level' },
  ...(hasCap.value ? [{ key: 'harvest', label: 'Harvest', title: 'Harvested against source capacity' }] : []),
  { key: 'towers', label: 'Towers', title: 'Energy per tower' },
  { key: 'cpu', label: 'CPU', title: 'Room CPU' },
  { key: 'threat', label: 'Threat', title: 'Hostile creeps' },
]);

const rowsOut = computed(() => owned.value.map(({ r }) => ({ key: r.name, label: r.name, sub: `RCL${r.rcl}` })));

const medianCpu = computed(() => {
  const v = owned.value.map(({ r }) => r.cpuTotal || 0).filter((x) => x > 0).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : 0;
});

function bankDelta(name) {
  const s = props.roomSeries[name];
  if (!s || s.length < 2) return null;
  const v = (p) => (p.storage_energy || 0) + (p.terminal_energy || 0);
  return v(s.at(-1)) - v(s[0]);
}

function cellsFor({ r, h }) {
  const fill = r.energyCapacity ? r.energy / r.energyCapacity : null;
  const stored = storedEnergy(r);
  const delta = bankDelta(r.name);
  const tf = towerFill(r);
  const out = {
    health: { status: h.level, v: LEVEL_RANK[h.level], text: STATUS_WORD[h.level], note: h.reasons.map((x) => x.text).join(', ') || 'healthy' },
    spawn: fill === null ? null : { v: fill, text: `${Math.round(fill * 100)}%`, status: fill >= 0.7 ? 'good' : fill >= 0.3 ? 'warning' : 'critical' },
    bank: { v: stored, text: fmtCompact(stored), status: isStarved(r) ? 'critical' : r.policy === 'deficit' ? 'warning' : 'good', note: r.policy || '' },
    trend: delta === null ? null : { v: delta, text: fmtSigned(delta), status: delta < 0 && -delta > Math.max(1000, stored * 0.1) ? 'warning' : 'good' },
    ctl: r.rcl >= 8
      ? (() => {
        // Held over the last few points, not the frame's 20 ticks (an
        // upgrader being replaced reads as 0); gaps noted.
        const u = upgradeStats(r, props.roomSeries[r.name]);
        const gaps = u.gapShare !== null && u.gapShare >= GAP_WARN ? `, stopped ${Math.round(u.gapShare * 100)}% of the range` : '';
        return { v: u.recent, text: `${u.recent.toFixed(0)}/15`, status: u.recent >= 14 && !gaps ? 'good' : u.recent < 1 ? 'critical' : 'warning', note: `upgrade a tick against the cap${u.usual !== null ? `, usually ${u.usual.toFixed(0)}` : ''}${gaps}` };
      })()
      : { v: r.controllerProgressTotal ? r.controllerProgress / r.controllerProgressTotal : 0, text: `${Math.round((r.controllerProgressTotal ? r.controllerProgress / r.controllerProgressTotal : 0) * 100)}%`, status: 'good', note: `to RCL ${r.rcl + 1}` },
    towers: tf === null ? null : { v: tf, text: fmtCompact(Math.round(tf)), status: tf < TOWERS_READY ? (r.hostiles > 0 ? 'critical' : 'warning') : 'good', note: `${r.towerCount} tower${r.towerCount === 1 ? '' : 's'}` },
    cpu: { v: r.cpuTotal || 0, text: (r.cpuTotal || 0).toFixed(1), status: medianCpu.value && (r.cpuTotal || 0) > medianCpu.value * 2 ? 'warning' : 'good', note: `median ${medianCpu.value.toFixed(1)}` },
    threat: { v: r.hostiles || 0, text: r.hostiles ? String(r.hostiles) : '—', status: r.hostileOffence > 0 ? 'critical' : r.hostiles > 0 ? 'warning' : 'good' },
  };
  if (hasCap.value) {
    const harvest = Number(props.ledger[r.name]?.harvest) || 0;
    const share = r.harvestCap ? harvest / r.harvestCap : null;
    out.harvest = share === null ? null : { v: share, text: `${Math.round(Math.min(1, share) * 100)}%`, status: share >= 0.9 ? 'good' : share >= 0.7 ? 'warning' : 'critical', note: `${harvest.toFixed(1)} of ${r.harvestCap}/t` };
  }
  return out;
}

const values = computed(() => owned.value.map((x) => {
  const c = cellsFor(x);
  return cols.value.map((col) => c[col.key] ?? null);
}));
</script>
