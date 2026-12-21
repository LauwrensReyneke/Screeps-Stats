<template>
  <Panel v-if="rows.length" title="Room energy buffers" :subtitle="subtitle">
    <template #info>
      Energy each room can draw on, as the bot counts it: storage plus the terminal above its 5K market
      reserve, on one scale so rooms compare. The tick is the room's <b>bank target</b> (the Bank per room setting, 10K by default). Each room plans its
      upgrading from what it earns (its <b>budget</b>): income less upkeep, plus whatever it holds over the target
      spread over 1,500 ticks (or less, to refill below it), so rooms settle at the target rather than run dry.
      Red: in deficit, now an emergency only (no bank and the spawn network under half full); amber: under the
      target and refilling; green: at or over it. The figure under each name is its upgrade allowance a tick.
      Lowest first; select a room for its detail.
    </template>
    <MeterList :rows="rows" />
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import Panel from './Panel.vue';
import MeterList from './MeterList.vue';
import { fmtCompact } from '../lib/format.js';
import { bankTargetOf, usableBank, BANK_TARGET } from '../lib/derive.js';

const props = defineProps({ rooms: { type: Array, default: () => [] } });
const emit = defineEmits(['open']);

// A room's own bank target when it sends one; the terminal's first 5K pays
// market freight and is not counted (lib/derive.js).
const targetOf = bankTargetOf;
const usable = usableBank;

const owned = computed(() => props.rooms.filter((r) => r.owned));
// One scale for every row: the fullest room, at least twice the deficit line.
// Wide enough that every room's target tick is on the bar (the target is a
// setting: 10K by default, 50K since 2026-12-18).
const scale = computed(() => Math.max(...owned.value.map((r) => targetOf(r) * 1.5), ...owned.value.map((r) => usable(r)), BANK_TARGET * 3));

const rows = computed(() => owned.value.map((r) => {
  const e = usable(r);
  // Deficit is the bot's emergency (ECO-30); under the target is refilling.
  const target = targetOf(r);
  const status = r.policy === 'deficit' ? 'critical'
    : (r.policy === 'bootstrap' || e < target) ? 'warning' : 'good';
  const allowance = r.budget ? `${Number(r.budget.allowance).toFixed(1)}/t allowed` : 'no budget yet';
  return {
    key: r.name,
    label: r.name,
    sub: `${r.policy || '—'} · ${allowance} · ${Number(r.upgradePerTick || 0).toFixed(0)}/t upgraded`,
    value: e,
    max: scale.value,
    display: fmtCompact(e),
    status,
    markers: [{ at: target, label: `bank target ${fmtCompact(target)}` }],
    title: `${r.name}: ${Math.round(e).toLocaleString('en')} usable (storage ${fmtCompact(r.storageEnergy)}, terminal ${fmtCompact(r.terminalEnergy)}) · ${r.policy}`,
    onClick: () => emit('open', r.name),
  };
}).sort((a, b) => a.value - b.value));

const subtitle = computed(() => {
  const deficit = owned.value.filter((r) => r.policy === 'deficit').length;
  const under = rows.value.filter((r) => r.status === 'warning').length;
  const total = rows.value.reduce((n, r) => n + r.value, 0);
  return `${fmtCompact(total)} usable · ${deficit} in deficit · ${under} refilling to the bank target`;
});
</script>
