<template>
  <!-- Exactly what will change, before anything is sent to the live game. A
       modal dialog: focus is held inside it and Esc or Cancel closes it.
       Driven by Dialog's own `open`, not a leave transition: a transition
       wrapper left the dialog stuck open once its content cleared. -->
  <Dialog :open="!!s.confirm.value" class="relative z-50" :initialFocus="primary" @close="s.cancel()">
    <div class="dialog-in fixed inset-0 bg-ink/25" aria-hidden="true" />
    <div class="fixed inset-0 flex items-end justify-center p-4 sm:items-center">
      <DialogPanel v-if="c" class="dialog-in overlay w-[min(36rem,calc(100vw-2rem))] rounded-xl p-4 !shadow-2xl">
        <DialogTitle class="text-base font-medium text-slate-900">{{ c.title }}</DialogTitle>
        <ul class="mt-1.5 text-sm text-slate-600">
          <li v-for="ch in c.changes" :key="ch.key">{{ ch.label }}: <b class="text-slate-900">{{ fmtValue(ch.key, ch.from) }} → {{ fmtValue(ch.key, ch.to) }}</b></li>
        </ul>
        <p class="mt-1.5 text-2xs text-slate-500">
          Sends <code class="text-slate-700">{{ s.command(c.apply) }}</code> to the live game; it applies on the bot's next tick.
        </p>
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <button v-if="s.enabled.value" ref="primary" type="button" class="btn-primary h-7 px-2.5 text-xs" :disabled="s.sending.value" @click="s.apply()">
            <font-awesome-icon v-if="s.sending.value" :icon="faSpinner" class="mr-1 animate-spin" />Apply in the game
          </button>
          <button v-else ref="primary" type="button" class="btn-primary h-7 px-2.5 text-xs" @click="s.copy(s.command(c.apply))">
            {{ s.copied.value ? 'Copied' : 'Copy the console command' }}
          </button>
          <button type="button" class="btn-outline h-7 px-2.5 text-xs" @click="s.cancel()">Cancel</button>
          <span v-if="s.message.value" role="status" class="text-xs font-semibold" :class="s.message.value.error ? 'text-rose-600' : 'text-emerald-600'">{{ s.message.value.text }}</span>
        </div>
      </DialogPanel>
    </div>
  </Dialog>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/vue';
import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { useStrategyActions } from '../composables/useStrategyActions.js';
import { fmtValue } from '../lib/strategy.js';

const s = useStrategyActions();
const c = computed(() => s.confirm.value);
const primary = ref(null);
onMounted(s.loadLog);
</script>
