<template>
  <!-- Leaks of one unit, biggest first, on one scale: what it is, how much a
       tick, its share, why it happens, and where. -->
  <section class="card">
    <header class="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-slate-200 px-5 py-3">
      <h2 class="text-[14px] font-medium text-slate-900">{{ title }}</h2>
      <span class="text-[12px] text-slate-500">{{ subtitle }}</span>
    </header>

    <ol class="flex flex-col divide-y divide-slate-200">
      <li v-for="item in shown" :key="item.key" class="px-5 py-3">
        <div class="flex items-baseline gap-2">
          <span class="text-[13px] font-medium text-slate-900">{{ item.label }}</span>
          <span class="rounded-md px-1.5 py-px text-[11px]" :class="item.kind === 'lost' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'">{{ item.kind }}</span>
          <span class="ml-auto shrink-0 text-[13px] font-semibold tabular-nums text-slate-900">
            <template v-if="item.measured && item.perTick !== null">{{ fmt(item.perTick) }}<span class="text-xs font-semibold text-slate-400">{{ unit }}</span></template>
            <span v-else class="text-xs font-semibold text-slate-400" title="Measured once the bot's ECO-37 change is deployed">not measured yet</span>
          </span>
          <span v-if="item.measured && item.perTick !== null && base" class="w-12 shrink-0 text-right text-xs font-medium tabular-nums text-slate-500">{{ pct(item.perTick) }}</span>
        </div>
        <div class="mt-1.5 h-1.5 w-full rounded-full bg-slate-100">
          <div
            class="h-full rounded-full transition-[width] duration-700"
            :class="item.kind === 'lost' ? 'bg-rose-500' : 'bg-slate-400'"
            :style="{ width: `${max > 0 && item.perTick ? Math.max(1, (item.perTick / max) * 100) : 0}%` }"
          ></div>
        </div>
        <p class="mt-1 text-xs leading-snug text-slate-500">{{ item.why }}</p>
        <div v-if="item.rooms?.length || item.roles?.length" class="mt-1 flex flex-wrap items-center gap-1 text-[11px]">
          <span class="text-slate-500">{{ item.rooms?.length ? 'Most in' : 'By role' }}</span>
          <button
            v-for="r in item.rooms || []" :key="r" type="button"
            class="rounded-md border border-slate-200 px-1.5 py-px font-mono text-slate-700 hover:border-slate-300 hover:text-slate-900"
            @click="$emit('open-room', r)"
          >{{ r }}</button>
          <span v-for="r in item.roles || []" :key="r" class="rounded-md border border-slate-200 px-1.5 py-px text-slate-600">{{ r }}</span>
        </div>
      </li>
    </ol>
    <p v-if="pending.length" class="border-t border-slate-200 px-5 py-2.5 text-xs text-slate-500">
      <font-awesome-icon :icon="faHourglassHalf" class="mr-1" />Not measured yet (bot ECO-37): {{ pending.map((i) => i.label.toLowerCase()).join(', ') }}.
    </p>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { faHourglassHalf } from '@fortawesome/free-solid-svg-icons';

const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  icon: { type: [Object, Array], required: true },
  items: { type: Array, default: () => [] },
  unit: { type: String, default: '/t' },
  // What each share is of (energy potential, CPU used); none: no shares.
  base: { type: Number, default: 0 },
  digits: { type: Number, default: 1 },
});
defineEmits(['open-room']);

// Measured items are listed; the rest are named in one line below them.
const shown = computed(() => props.items.filter((i) => i.measured && i.perTick !== null));
const pending = computed(() => props.items.filter((i) => !(i.measured && i.perTick !== null)));
const max = computed(() => Math.max(0, ...props.items.map((i) => i.perTick || 0)));
const fmt = (v) => v.toFixed(v >= 100 ? 0 : props.digits);
const pct = (v) => `${((v / props.base) * 100).toFixed(v / props.base < 0.01 ? 1 : 0)}%`;
</script>
