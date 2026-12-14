<template>
  <Panel v-if="rows.length" title="Memory" :icon="faMemory" :subtitle="subtitle">
    <template #info>
      What Memory is made of, by top-level key, largest first; each with its largest entries. The game charges
      for serialising all of Memory at the end of every tick, so its size is CPU every tick: the bot measures that
      overhead from the bucket (shown on the CPU card). Measured every 1,000 ticks.
    </template>
    <MeterList :rows="rows" />
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faMemory } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import MeterList from './MeterList.vue';
import { fmtBytes, fmtInt } from '../lib/format.js';

const props = defineProps({
  memory: { type: Object, default: null },
  overhead: { type: Number, default: null },
  tick: { type: Number, default: 0 },
});

const rows = computed(() => {
  const keys = props.memory?.keys || [];
  const max = Math.max(1, ...keys.map((k) => k.bytes));
  return keys.slice(0, 12).map((k) => ({
    key: k.key,
    label: k.key,
    // The largest entry and what fills it most.
    sub: k.top.length
      ? `${k.entries ? `${fmtInt(k.entries)} entries · ` : ''}${k.top[0].key} ${fmtBytes(k.top[0].bytes)}` +
        ((k.top[0].fields || []).length ? ` (${k.top[0].fields.slice(0, 2).map((f) => `${f.key} ${fmtBytes(f.bytes)}`).join(', ')})` : '')
      : (k.entries ? `${fmtInt(k.entries)} entries` : ''),
    value: k.bytes,
    max,
    display: fmtBytes(k.bytes),
    status: 'neutral',
    // Hover: each largest entry with its largest fields.
    title: `${k.key}: ${fmtInt(k.bytes)} bytes` + (k.top.length
      ? '\n' + k.top.map((t) => `${t.key} ${fmtInt(t.bytes)}${(t.fields || []).length ? `: ${t.fields.map((f) => `${f.key} ${fmtInt(f.bytes)}`).join(', ')}` : ''}`).join('\n')
      : ''),
  }));
});

const subtitle = computed(() => {
  const m = props.memory;
  if (!m) return '';
  const age = props.tick && m.t ? ` · measured ${fmtInt(props.tick - m.t)} ticks ago` : '';
  const oh = Number.isFinite(props.overhead) ? ` · end-of-tick overhead ${props.overhead.toFixed(2)} CPU` : '';
  return `${fmtBytes(m.total)} in all${oh}${age}`;
});
</script>
