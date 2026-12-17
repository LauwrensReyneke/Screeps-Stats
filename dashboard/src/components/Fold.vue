<template>
  <!-- A panel that can fold to one line: its title and what it says. Open or
       folded is remembered per panel. -->
  <div :id="id" class="fold relative">
    <template v-if="open">
      <slot />
      <button
        type="button"
        class="absolute -top-2.5 right-5 z-10 flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500 shadow-sm hover:border-slate-300 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
        :aria-label="`Fold ${title}`"
        @click="open = false"
      ><font-awesome-icon :icon="faChevronUp" class="text-[8px]" />Fold</button>
    </template>
    <button
      v-else
      type="button"
      class="card flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
      :aria-label="`Show ${title}`"
      @click="open = true"
    >
      <font-awesome-icon v-if="icon" :icon="icon" class="text-sm text-indigo-500" />
      <span class="text-[15px] font-bold text-slate-900">{{ title }}</span>
      <span v-if="summary" class="min-w-0 truncate text-sm text-slate-500">{{ summary }}</span>
      <span class="ml-auto flex shrink-0 items-center gap-1 text-xs font-bold text-indigo-600">
        Show <font-awesome-icon :icon="faChevronDown" class="text-[9px]" />
      </span>
    </button>
  </div>
</template>

<script setup>
import { faChevronDown, faChevronUp } from '@fortawesome/free-solid-svg-icons';
import { usePref } from '../lib/prefs.js';

const props = defineProps({
  id: { type: String, required: true },
  title: { type: String, required: true },
  summary: { type: String, default: '' },
  icon: { type: [Object, Array], default: null },
  // Folded until opened, for panels that rarely change.
  folded: { type: Boolean, default: false },
});

const open = usePref(`fold.${props.id}`, !props.folded);
</script>
