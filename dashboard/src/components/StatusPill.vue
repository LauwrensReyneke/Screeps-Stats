<template>
  <!-- A state as an icon and a word, never colour alone. `quiet` drops the
       tint for dense rows, where a tinted chip on every line is noise. -->
  <span
    class="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium leading-none"
    :class="quiet ? s.quiet : ['rounded-md px-1.5 py-[3px]', s.chip]"
  >
    <font-awesome-icon v-if="s.icon" :icon="s.icon" class="text-[10px]" :class="quiet ? s.fg : ''" />
    <span :class="quiet ? 'text-slate-600' : ''">{{ label || s.word }}</span>
  </span>
</template>

<script setup>
import { computed } from 'vue';
import { faCircleCheck, faCircleExclamation, faTriangleExclamation, faCircleInfo } from '@fortawesome/free-solid-svg-icons';

const props = defineProps({
  // critical | warning | good | info | neutral
  level: { type: String, default: 'neutral' },
  label: { type: String, default: '' },
  quiet: { type: Boolean, default: false },
});

const STATE = {
  critical: { word: 'Act', icon: faCircleExclamation, chip: 'bg-rose-50 text-rose-700', fg: 'text-rose-500' },
  warning: { word: 'Watch', icon: faTriangleExclamation, chip: 'bg-amber-50 text-amber-700', fg: 'text-amber-500' },
  good: { word: 'OK', icon: faCircleCheck, chip: 'bg-emerald-50 text-emerald-700', fg: 'text-emerald-500' },
  info: { word: 'FYI', icon: faCircleInfo, chip: 'bg-slate-100 text-slate-600', fg: 'text-slate-400' },
  neutral: { word: '', icon: null, chip: 'bg-slate-100 text-slate-600', fg: 'text-slate-400' },
};
const s = computed(() => STATE[props.level] || STATE.neutral);
</script>
