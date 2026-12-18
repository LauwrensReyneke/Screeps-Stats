<template>
  <!-- Jump anywhere: a view, a section, a room, a setting, an action.
       Cmd/Ctrl+K or / to open; arrows and Enter to choose; Esc to close. -->
  <TransitionRoot :show="open" as="template">
    <Dialog as="div" class="relative z-50" :initialFocus="input" @close="$emit('close')">
      <TransitionChild as="template" enter="duration-150 ease-out" enter-from="opacity-0" enter-to="opacity-100" leave="duration-100" leave-from="opacity-100" leave-to="opacity-0">
        <div class="fixed inset-0 bg-ink/30" />
      </TransitionChild>
      <div class="fixed inset-0 flex items-start justify-center px-4 pt-[14vh]">
        <TransitionChild as="template" enter="duration-150 ease-out" enter-from="opacity-0 scale-[0.98]" enter-to="opacity-100 scale-100" leave="duration-100" leave-from="opacity-100" leave-to="opacity-0">
          <DialogPanel class="overlay w-full max-w-[600px] overflow-hidden rounded-xl !shadow-2xl">
            <DialogTitle class="sr-only">Search or jump to</DialogTitle>
            <div class="flex items-center gap-3 border-b border-slate-200 px-4">
              <font-awesome-icon :icon="faMagnifyingGlass" class="text-[13px] text-slate-400" />
              <input
                ref="input" v-model="q" type="text" placeholder="Search rooms, views, sections, settings…"
                class="h-12 flex-1 bg-transparent text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
                role="combobox" aria-expanded="true" aria-controls="palette-list" :aria-activedescendant="results[active] ? `pal-${active}` : undefined"
                @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" @keydown.enter.prevent="choose(results[active])"
              />
              <kbd class="kbd">esc</kbd>
            </div>

            <ul id="palette-list" role="listbox" class="max-h-[52vh] overflow-y-auto p-1.5">
              <li v-if="!q && results.length" class="px-2.5 pb-1 pt-1.5 text-[11px] text-slate-400" role="presentation">Suggested</li>
              <li v-if="!results.length" class="px-4 py-8 text-center text-[13px] text-slate-500" role="presentation">Nothing matches “{{ q }}”.</li>
              <li
                v-for="(r, i) in results" :id="`pal-${i}`" :key="r.id" role="option" :aria-selected="i === active"
                class="flex h-10 cursor-pointer items-center gap-3 rounded-md px-2.5"
                :class="i === active ? 'bg-slate-100' : ''"
                @mousemove="active = i" @click="choose(r)"
              >
                <font-awesome-icon :icon="r.icon" class="w-3.5 text-[11px] text-slate-400" />
                <span class="min-w-0 flex-1 truncate text-[13px]">
                  <span class="text-slate-900" :class="r.kind === 'room' || r.kind === 'plan' ? 'font-mono text-[12.5px] ' : ''">{{ r.label }}</span>
                  <span v-if="r.sub" class="ml-2 text-slate-500">{{ r.sub }}</span>
                </span>
                <StatusPill v-if="r.status === 'critical' || r.status === 'warning'" :level="r.status" quiet />
                <span class="w-16 shrink-0 text-right text-[11px] text-slate-400">{{ KIND[r.kind] || r.kind }}</span>
              </li>
            </ul>

            <footer class="flex items-center gap-4 border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500">
              <span class="inline-flex items-center gap-1"><kbd class="kbd">↑</kbd><kbd class="kbd">↓</kbd> move</span>
              <span class="inline-flex items-center gap-1"><kbd class="kbd">↵</kbd> open</span>
              <span class="ml-auto inline-flex items-center gap-1"><kbd class="kbd">1</kbd>–<kbd class="kbd">8</kbd> views · <kbd class="kbd">R</kbd> refresh</span>
            </footer>
          </DialogPanel>
        </TransitionChild>
      </div>
    </Dialog>
  </TransitionRoot>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { Dialog, DialogPanel, DialogTitle, TransitionRoot, TransitionChild } from '@headlessui/vue';
import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons';
import StatusPill from './StatusPill.vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  // [{ id, kind, label, sub?, icon, status?, keywords?, run: () => void }]
  items: { type: Array, default: () => [] },
});
const emit = defineEmits(['close']);

const KIND = { view: 'View', section: 'Section', room: 'Room', plan: 'Layout', setting: 'Setting', action: 'Action', range: 'Range', suggestion: 'Suggestion' };
const input = ref(null);
const q = ref('');
const active = ref(0);

// Every word typed must appear, in the label or its keywords; a match at
// the start of the label ranks first.
const results = computed(() => {
  const words = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return props.items.filter((i) => i.top).slice(0, 12);
  return props.items
    .map((i) => {
      const hay = `${i.label} ${i.sub || ''} ${i.keywords || ''} ${i.kind}`.toLowerCase();
      if (!words.every((w) => hay.includes(w))) return null;
      const label = i.label.toLowerCase();
      const score = (label.startsWith(words[0]) ? 0 : label.includes(words[0]) ? 1 : 2) + (i.status === 'critical' ? -0.5 : i.status === 'warning' ? -0.25 : 0);
      return { i, score };
    })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score)
    .slice(0, 30)
    .map((x) => x.i);
});

watch(results, () => { active.value = 0; });
watch(() => props.open, (o) => { if (o) { q.value = ''; active.value = 0; } });

function move(d) {
  const n = results.value.length;
  if (!n) return;
  active.value = (active.value + d + n) % n;
  document.getElementById(`pal-${active.value}`)?.scrollIntoView({ block: 'nearest' });
}
function choose(r) {
  if (!r) return;
  emit('close');
  // After the dialog lets go of focus and scroll.
  setTimeout(() => r.run(), 60);
}
</script>
