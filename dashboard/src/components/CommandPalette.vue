<template>
  <!-- Jump anywhere: a view, a section, a room, a setting, an action.
       Cmd/Ctrl+K or / to open; arrows and Enter to choose; Esc to close. -->
  <TransitionRoot :show="open" as="template">
    <Dialog as="div" class="relative z-50" :initialFocus="input" @close="$emit('close')">
      <TransitionChild as="template" enter="duration-150 ease-out" enter-from="opacity-0" enter-to="opacity-100" leave="duration-100" leave-from="opacity-100" leave-to="opacity-0">
        <div class="fixed inset-0 bg-ink/40 backdrop-blur-[2px]" />
      </TransitionChild>
      <div class="fixed inset-0 flex items-start justify-center px-4 pt-[12vh]">
        <TransitionChild as="template" enter="duration-150 ease-out" enter-from="opacity-0 scale-95" enter-to="opacity-100 scale-100" leave="duration-100" leave-from="opacity-100" leave-to="opacity-0">
          <DialogPanel class="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <DialogTitle class="sr-only">Go to</DialogTitle>
            <div class="flex items-center gap-2.5 border-b border-slate-100 px-4">
              <font-awesome-icon :icon="faMagnifyingGlass" class="text-sm text-slate-400" />
              <input
                ref="input" v-model="q" type="text" placeholder="A room, a view, a section, a setting…"
                class="h-12 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                role="combobox" aria-controls="palette-list" :aria-activedescendant="results[active] ? `pal-${active}` : undefined"
                @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" @keydown.enter.prevent="choose(results[active])"
              />
              <kbd class="kbd">esc</kbd>
            </div>
            <ul id="palette-list" role="listbox" class="max-h-[50vh] overflow-y-auto py-1.5">
              <li v-if="!results.length" class="px-4 py-6 text-center text-sm text-slate-400">Nothing matches "{{ q }}".</li>
              <li
                v-for="(r, i) in results" :id="`pal-${i}`" :key="r.id" role="option" :aria-selected="i === active"
                class="mx-1.5 flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2"
                :class="i === active ? 'bg-indigo-50' : ''"
                @mousemove="active = i" @click="choose(r)"
              >
                <font-awesome-icon :icon="r.icon" class="w-4 text-xs text-slate-400" />
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm font-bold text-slate-900">{{ r.label }}</span>
                  <span v-if="r.sub" class="block truncate text-[11px] text-slate-500">{{ r.sub }}</span>
                </span>
                <span v-if="r.status && DOT[r.status]" class="size-2 rounded-full" :class="DOT[r.status]"></span>
                <span class="text-[10px] font-bold uppercase tracking-wide text-slate-400">{{ r.kind }}</span>
              </li>
            </ul>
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

const props = defineProps({
  open: { type: Boolean, default: false },
  // [{ id, kind, label, sub?, icon, status?, keywords?, run: () => void }]
  items: { type: Array, default: () => [] },
});
const emit = defineEmits(['close']);

const DOT = { warning: 'bg-amber-500', critical: 'bg-rose-500' };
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
  if (n) active.value = (active.value + d + n) % n;
}
function choose(r) {
  if (!r) return;
  emit('close');
  // After the dialog lets go of focus and scroll.
  setTimeout(() => r.run(), 60);
}
</script>
