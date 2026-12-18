<template>
  <!-- Which rooms earn their CPU: upgrading a tick for each CPU a tick, best
       first, against the colony's average. -->
  <Panel title="Value per room" :icon="faScaleUnbalanced" :subtitle="subtitle">
    <template #info>
      Every room's upgrading adds to GCL, whatever its level, so a room's value is its <b>upgrading a tick</b>
      (energy into its controller, averaged over the range) for each <b>CPU a tick</b> it costs (its creeps and
      structures; the colony's shared overhead is left out). The bar is set against the best room, the line
      marks the colony's average. <b>To controller</b> is the share of the room's own income (harvest and
      remote) that reaches its controller. A room below RCL8 is also paying for its next level, so a low
      figure there is partly an investment.
    </template>

    <p v-if="!rows.length" class="py-6 text-center text-sm text-slate-400">No room CPU measured in this range yet.</p>
    <div v-else class="-mx-1 overflow-x-auto px-1">
      <table class="w-full min-w-[640px] text-sm">
        <thead class="text-left text-[11px] uppercase tracking-wide text-slate-400">
          <tr>
            <th class="py-1.5 pr-3 font-bold">Room</th>
            <th class="py-1.5 pr-3 text-right font-bold">Upgrading</th>
            <th class="py-1.5 pr-3 text-right font-bold">CPU</th>
            <th class="w-1/3 py-1.5 pr-3 font-bold">Upgrading per CPU</th>
            <th class="py-1.5 pr-3 text-right font-bold">To controller</th>
            <th class="py-1.5 font-bold"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.name" class="cursor-pointer border-t border-slate-100 hover:bg-slate-50" @click="$emit('open', r.name)">
            <td class="py-2 pr-3 font-bold text-slate-900">{{ r.name }} <span class="text-xs font-medium text-slate-400">RCL{{ r.rcl }}</span></td>
            <td class="py-2 pr-3 text-right tabular-nums">{{ r.upgrade.toFixed(1) }}/t</td>
            <td class="py-2 pr-3 text-right tabular-nums">{{ r.cpu.toFixed(2) }}</td>
            <td class="py-2 pr-3">
              <div class="relative flex items-center gap-2">
                <div class="relative h-3 flex-1 rounded bg-slate-100">
                  <div class="h-3 rounded" :class="BAR[r.level]" :style="{ width: `${r.perCpu !== null ? Math.max(2, (r.perCpu / best) * 100) : 0}%` }"></div>
                  <div v-if="colony.perCpu" class="absolute -top-0.5 h-4 w-0.5 rounded bg-slate-500" :style="{ left: `${(colony.perCpu / best) * 100}%` }" title="colony average"></div>
                </div>
                <span class="w-10 text-right text-xs font-bold tabular-nums text-slate-900">{{ r.perCpu !== null ? r.perCpu.toFixed(1) : '—' }}</span>
              </div>
            </td>
            <td class="py-2 pr-3 text-right tabular-nums text-slate-700">{{ r.toController !== null ? `${Math.round(r.toController * 100)}%` : '—' }}</td>
            <td class="py-2">
              <span class="whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold" :class="CHIP[r.level]">{{ r.note }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faScaleUnbalanced } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import { roomValue } from '../lib/value.js';

const props = defineProps({
  rooms: { type: Array, default: () => [] },
  roomSeries: { type: Object, default: () => ({}) },
  ledger: { type: Object, default: () => ({}) },
  rangeLabel: { type: String, default: 'the range' },
});
defineEmits(['open']);

const BAR = { good: 'bg-emerald-500', neutral: 'bg-indigo-400', warning: 'bg-amber-500' };
const CHIP = { good: 'bg-emerald-50 text-emerald-700', neutral: 'bg-slate-100 text-slate-600', warning: 'bg-amber-50 text-amber-800' };

const value = computed(() => roomValue(props.rooms, props.roomSeries, props.ledger));
const rows = computed(() => value.value.rows);
const colony = computed(() => value.value.colony);
const best = computed(() => Math.max(0.01, ...rows.value.map((r) => r.perCpu || 0)));
const subtitle = computed(() => {
  const c = colony.value;
  if (!c.perCpu) return `over ${props.rangeLabel}`;
  const low = rows.value.filter((r) => r.level === 'warning');
  return `over ${props.rangeLabel}: the colony upgrades ${c.perCpu.toFixed(1)} a tick per CPU${low.length ? `; ${low.map((r) => r.name).join(', ')} under half that` : ''}`;
});
</script>
