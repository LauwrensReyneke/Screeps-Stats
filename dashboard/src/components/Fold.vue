<template>
  <!-- A section that can fold to one line: its title and what it says. Open
       or folded is remembered per section. The Fold button shows on hover or
       focus, and always on a touch screen. -->
  <div :id="id" class="fold group/fold relative min-w-0">
    <template v-if="open">
      <slot />
      <button
        type="button"
        class="reveal absolute -top-2.5 right-5 z-10 inline-flex h-5 items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 text-2xs font-medium text-slate-500 hover:text-slate-900"
        :aria-label="`Fold ${title}`" :aria-expanded="true"
        @click="open = false"
      ><font-awesome-icon :icon="faChevronUp" class="text-[8px]" />Fold</button>
    </template>
    <button
      v-else
      type="button"
      class="card card-lift flex w-full items-center gap-3 px-5 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
      :aria-label="`Show ${title}`" :aria-expanded="false"
      @click="open = true"
    >
      <font-awesome-icon :icon="faChevronRight" class="text-[9px] text-slate-400" />
      <span class="shrink-0 text-base font-medium text-slate-900">{{ title }}</span>
      <span v-if="summary" class="min-w-0 truncate text-sm text-slate-500">{{ summary }}</span>
      <span class="ml-auto shrink-0 text-xs font-medium text-slate-400">Show</span>
    </button>
  </div>
</template>

<script setup>
import { faChevronRight, faChevronUp } from '@fortawesome/free-solid-svg-icons';
import { usePref } from '../lib/prefs.js';

const props = defineProps({
  id: { type: String, required: true },
  title: { type: String, required: true },
  summary: { type: String, default: '' },
  // Folded until opened, for sections that rarely change.
  folded: { type: Boolean, default: false },
});

const open = usePref(`fold.${props.id}`, !props.folded);
</script>
