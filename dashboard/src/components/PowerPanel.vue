<template>
  <!-- Nothing happening (GPL 0, no power held or processed, no operator): one
       status line instead of a panel of zeros. The panel returns with activity. -->
  <section v-if="power && idle" class="card flex flex-wrap items-baseline gap-x-3 gap-y-1 px-5 py-3">
    <h2 class="text-[14px] font-medium text-slate-900">Power</h2>
    <p class="text-[13px] text-slate-500">
      GPL {{ power.gpl.level }}, nothing processed yet<span v-if="power.spawn"> · Power Spawn in <span class="font-mono text-[12px]">{{ power.spawn }}</span></span><span v-if="power.buyStatus"> · buying: {{ power.buyStatus }}</span>
    </p>
  </section>
  <Panel v-else-if="power" title="Power" :icon="faBolt" :subtitle="subtitle">
    <template #info>
      Global Power Level (GPL) buys power creeps: one level creates the operator, one per power. Its
      <b>OPERATE_LAB</b> makes an operated lab react 7 units instead of 5 (+40%), where lab time caps the boosts.
      GPL N needs 1,000 × N² power processed, at 50 energy each; the bot processes one every
      {{ power.processEvery || 10 }} ticks while the hub has 10K energy to spare, and buys power (and later ops) under
      1.25× the market average from a small budget, never below 20M credits. Target: GPL {{ power.target }}.
    </template>
    <div class="grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div>
        <div class="flex items-baseline gap-2">
          <span class="text-[26px] font-semibold tracking-tight text-slate-900">GPL {{ power.gpl.level }}</span>
          <span class="text-[13px] font-medium text-slate-400">→ {{ power.gpl.level + 1 }}</span>
        </div>
        <Meter class="mt-2" :value="power.gpl.progress" :max="Math.max(1, power.gpl.progressTotal)" status="neutral" label="GPL progress" />
        <p class="mt-1 text-xs text-slate-500">
          {{ fmtInt(power.gpl.progress) }} of {{ fmtInt(power.gpl.progressTotal) }} power to the next level ·
          {{ fmtInt(power.processed) }} processed by this bot
        </p>
      </div>
      <dl class="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-4">
        <div v-for="f in facts" :key="f.label" class="bg-white px-3 py-2.5">
          <dt class="text-[12px] text-slate-500">{{ f.label }}</dt>
          <dd class="mt-0.5 text-[15px] font-semibold tracking-tight text-slate-900">{{ f.value }}</dd>
          <dd class="text-[11px] text-slate-500">{{ f.sub }}</dd>
        </div>
      </dl>
    </div>
    <p v-if="power.buyStatus" class="mt-3 text-xs text-slate-500">
      Buying: <span class="text-slate-700">{{ power.buyStatus }}</span>
    </p>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faBolt } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import Meter from './Meter.vue';
import { fmtInt } from '../lib/format.js';

const props = defineProps({ power: { type: Object, default: null } });

// PWR_* ids as the game numbers them.
const POWER_NAMES = { 1: 'GENERATE_OPS', 5: 'OPERATE_LAB' };

const facts = computed(() => {
  const p = props.power;
  const c = p.creep || {};
  const powers = Object.entries(c.powers || {}).map(([k, v]) => `${POWER_NAMES[k] || k} ${v}`).join(', ');
  return [
    { label: 'Power', value: fmtInt(p.held.power), sub: p.price.power ? `${p.price.power} a unit` : 'price unknown' },
    { label: 'Ops', value: fmtInt(p.held.ops + (c.ops || 0)), sub: p.price.ops ? `${p.price.ops} a unit` : 'price unknown' },
    { label: 'Operator', value: c.name ? `level ${c.level}` : '—', sub: c.name ? (c.spawned ? `in ${c.room} · ${fmtInt(c.ticksToLive || 0)} t` : 'not spawned') : `${c.freeLevels || 0} free level` },
    { label: 'Powers', value: powers ? String(Object.keys(c.powers).length) : '0', sub: powers || 'none yet' },
  ];
});

// Idle: no level, nothing held or processed, no operator.
const idle = computed(() => {
  const p = props.power;
  if (!p) return false;
  return !p.gpl?.level && !p.processed && !p.held?.power && !p.held?.ops && !p.creep?.name;
});

const subtitle = computed(() => {
  const p = props.power;
  if (!p) return '';
  return p.spawn ? `Power Spawn in ${p.spawn} · one power every ${p.processEvery} ticks` : 'no Power Spawn at the hub';
});
</script>
