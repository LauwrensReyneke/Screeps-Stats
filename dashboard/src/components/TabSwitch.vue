<template>
  <!-- One of a few options: a group of toggle buttons (aria-pressed), not
       tabs. Nothing here owns a tab panel; the choice changes what the
       surrounding panel shows, so a toggle group is what a screen reader
       should announce. Arrow keys move between the options. -->
  <div
    role="group" :aria-label="label"
    class="flex items-center rounded-md border border-slate-200 p-0.5" :class="size === 'md' ? 'h-8' : 'h-7'"
    @keydown="onKey"
  >
    <button
      v-for="t in tabs" :key="t.key" ref="buttons" type="button"
      class="h-full rounded-[4px] px-2 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
      :class="t.key === modelValue ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900'"
      :aria-pressed="t.key === modelValue"
      @click="$emit('update:modelValue', t.key)"
    >{{ t.label }}<span v-if="t.count !== undefined && t.count !== null" class="ml-1 text-slate-400">{{ t.count }}</span></button>
  </div>
</template>

<script setup>
import { ref } from 'vue';

const props = defineProps({
  // [{ key, label, count? }]
  tabs: { type: Array, required: true },
  modelValue: { type: String, required: true },
  // What the group chooses, for assistive tech ("Metric", "Show").
  label: { type: String, default: 'Show' },
  // sm (h-7) | md (h-8)
  size: { type: String, default: 'sm' },
});
const emit = defineEmits(['update:modelValue']);

const buttons = ref([]);
function onKey(e) {
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!d) return;
  const i = props.tabs.findIndex((t) => t.key === props.modelValue);
  const next = (Math.max(0, i) + d + props.tabs.length) % props.tabs.length;
  emit('update:modelValue', props.tabs[next].key);
  buttons.value[next]?.focus();
  e.preventDefault();
}
</script>
