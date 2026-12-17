<template>
  <!-- A view's answer first: a sentence that says how it stands, then its
       headline numbers as tiles. -->
  <section class="flex flex-col gap-3">
    <div class="card flex items-start gap-3 px-5 py-3.5">
      <span class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full" :class="STATE[status].box">
        <font-awesome-icon :icon="STATE[status].icon" class="text-sm" :class="STATE[status].fg" />
      </span>
      <div class="min-w-0">
        <p class="text-[15px] font-extrabold leading-snug text-slate-900">{{ headline }}</p>
        <p v-if="detail" class="mt-0.5 text-sm text-slate-500">{{ detail }}</p>
      </div>
    </div>
    <div v-if="tiles.length" class="grid grid-cols-2 gap-3" :class="tiles.length >= 4 ? 'md:grid-cols-4' : 'md:grid-cols-3'">
      <VitalTile v-for="t in tiles" :key="t.label" v-bind="t" />
    </div>
  </section>
</template>

<script setup>
import { faCircleCheck, faTriangleExclamation, faCircleExclamation, faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import VitalTile from './VitalTile.vue';

defineProps({
  headline: { type: String, required: true },
  detail: { type: String, default: '' },
  // good | warning | critical | neutral
  status: { type: String, default: 'neutral' },
  tiles: { type: Array, default: () => [] },
});

const STATE = {
  neutral: { icon: faCircleInfo, fg: 'text-indigo-500', box: 'bg-indigo-100' },
  good: { icon: faCircleCheck, fg: 'text-emerald-600', box: 'bg-emerald-100' },
  warning: { icon: faTriangleExclamation, fg: 'text-amber-600', box: 'bg-amber-100' },
  critical: { icon: faCircleExclamation, fg: 'text-rose-600', box: 'bg-rose-100' },
};
</script>
