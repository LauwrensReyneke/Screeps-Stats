<template>
  <!-- A view's answer first: how it stands in a sentence, then its headline
       numbers in one hairline-divided strip. -->
  <section class="flex flex-col gap-4">
    <div class="flex items-start gap-3">
      <StatusPill v-if="status !== 'neutral'" :level="status" class="mt-[3px]" />
      <div class="min-w-0">
        <p class="text-[15px] font-medium leading-snug text-slate-900">{{ headline }}</p>
        <p v-if="detail" class="mt-0.5 text-[13px] text-slate-500">{{ detail }}</p>
      </div>
    </div>
    <div
      v-if="tiles.length"
      class="grid gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200"
      :class="COLS[Math.min(tiles.length, 4)]"
    >
      <VitalTile v-for="t in tiles" :key="t.label" v-bind="t" />
    </div>
  </section>
</template>

<script setup>
import StatusPill from './StatusPill.vue';
import VitalTile from './VitalTile.vue';

// As many columns as tiles (up to four), so no empty cell is left over.
const COLS = { 1: 'grid-cols-1', 2: 'grid-cols-1 sm:grid-cols-2', 3: 'grid-cols-1 sm:grid-cols-3', 4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4' };

defineProps({
  headline: { type: String, required: true },
  detail: { type: String, default: '' },
  // good | warning | critical | neutral
  status: { type: String, default: 'neutral' },
  tiles: { type: Array, default: () => [] },
});
</script>
