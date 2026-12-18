<template>
  <!-- A surface with a title row. The title names the content; no icon. -->
  <section class="card flex min-w-0 flex-col">
    <header class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-slate-200 px-5 py-3">
      <div class="min-w-0">
        <div class="flex items-center gap-1.5">
          <h2 class="text-[14px] font-medium text-slate-900">{{ title }}</h2>
          <InfoPopover v-if="$slots.info" :label="`About ${title}`"><slot name="info" /></InfoPopover>
        </div>
        <p v-if="subtitle" class="mt-0.5 text-[12px] text-slate-500">{{ subtitle }}</p>
      </div>
      <div v-if="$slots.actions" class="no-scrollbar flex min-w-0 max-w-full items-center gap-2 overflow-x-auto"><slot name="actions" /></div>
    </header>
    <div class="flex-1 px-5 pb-5 pt-4"><slot /></div>
  </section>
</template>

<script setup>
import InfoPopover from './InfoPopover.vue';

defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  // Accepted from callers; titles carry the meaning, so it is not drawn.
  icon: { type: [Object, Array, String], default: null },
});
</script>
