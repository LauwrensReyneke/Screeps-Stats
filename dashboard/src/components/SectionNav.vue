<template>
  <!-- Jump to a section of a long view. Stays under the header while the
       view scrolls, and marks the section in view. -->
  <nav class="sticky z-30 -mx-2 bg-canvas/90 px-2 backdrop-blur-md" style="top: var(--header-h, 97px)" aria-label="Sections">
    <ul class="no-scrollbar flex gap-1 overflow-x-auto py-2">
      <li v-for="s in sections" :key="s.id" class="shrink-0">
        <button
          type="button"
          class="flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
          :class="active === s.id ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900'"
          :aria-current="active === s.id ? 'location' : undefined"
          @click="jump(s.id)"
        >
          <span v-if="DOT[s.status]" class="size-1.5 rounded-full" :class="DOT[s.status]" :aria-label="WORD[s.status]"></span>
          {{ s.label }}
        </button>
      </li>
    </ul>
  </nav>
</template>

<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue';

const props = defineProps({
  // [{ id, label, status? }]: id is the section element's id.
  sections: { type: Array, default: () => [] },
});

const DOT = { warning: 'bg-amber-500', critical: 'bg-rose-500' };
const WORD = { warning: 'watch', critical: 'act' };
const active = ref(null);

function jump(id) {
  const el = document.getElementById(id);
  if (!el) return;
  active.value = id;
  el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}

// The section in view: the last one whose top has passed under the bar.
function onScroll() {
  const line = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 97) + 80;
  let current = props.sections[0]?.id || null;
  for (const s of props.sections) {
    const el = document.getElementById(s.id);
    if (el && el.getBoundingClientRect().top <= line) current = s.id;
  }
  active.value = current;
}

onMounted(() => { window.addEventListener('scroll', onScroll, { passive: true }); onScroll(); });
onUnmounted(() => window.removeEventListener('scroll', onScroll));
watch(() => props.sections.map((s) => s.id).join(), () => requestAnimationFrame(onScroll));
</script>
