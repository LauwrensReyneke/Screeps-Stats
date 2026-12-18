<template>
  <div class="flex flex-col gap-5">
    <!-- What stops a change from landing. -->
    <div v-if="!values" class="rise flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-[13px] text-amber-800">
      <font-awesome-icon :icon="faTriangleExclamation" class="mt-0.5" />
      <p>The bot doesn't report its settings yet: they arrive with its strategy change (OPS-01, <code>lib.strategy</code>). Until it is pushed, the controls show the defaults and can't be applied.</p>
    </div>
    <div v-else-if="enabled === false" class="rise flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-[13px] text-slate-600">
      <font-awesome-icon :icon="faCircleInfo" class="mt-0.5 text-slate-400" />
      <p>Changes are sent to the game from the local server only (<code>npm run dev</code>), or a deployment with <code>GAME_ACTIONS_KEY</code>. Here, each change shows its console command to copy.</p>
    </div>

    <!-- Where the settings stand. -->
    <section class="rise card flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5">
      <p class="text-[14px] font-medium text-slate-900">
        <template v-if="!changedKeys.length">Every setting at its default</template>
        <template v-else>{{ changedKeys.length }} setting{{ changedKeys.length === 1 ? '' : 's' }} off the default</template>
        <span v-if="strategy?.preset" class="ml-1.5 rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px] font-normal text-slate-600">preset {{ PRESET[strategy.preset]?.label || strategy.preset }}</span>
      </p>
      <p v-if="strategy?.last" class="text-[13px] text-slate-500">
        Last change: <code class="text-slate-700">{{ strategy.last }}</code><span v-if="strategy.at && tick"> · {{ fmtInt(tick - strategy.at) }} ticks ago</span>
      </p>
      <p v-if="pendingCount" class="ml-auto flex items-center gap-1.5 text-xs text-slate-600">
        <font-awesome-icon :icon="faSpinner" class="animate-spin" /> {{ pendingCount }} change{{ pendingCount === 1 ? '' : 's' }} waiting for the next stats frame (about a minute)
      </p>
    </section>

    <!-- What the colony's state calls for. -->
    <section class="rise card px-5 py-4" style="animation-delay: 30ms">
      <header class="-mx-5 -mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-slate-200 px-5 py-3">
        <h2 class="text-[14px] font-medium text-slate-900">Suggested now</h2>
        <span class="text-xs text-slate-500">from the colony's state; nothing changes until you apply it</span>
      </header>
      <p v-if="!values" class="mt-2 text-[13px] text-slate-400">Suggestions need the bot's settings.</p>
      <p v-else-if="!suggested.length" class="mt-2 flex items-center gap-2 text-[13px] text-slate-500">
        <font-awesome-icon :icon="faCircleCheck" class="text-emerald-500" /> Nothing to change: the settings fit what the colony needs.
      </p>
      <ul v-else class="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
        <li v-for="sg in suggested" :key="sg.id" class="flex flex-col rounded-lg border px-3.5 py-3" :class="LEVEL[sg.level].box">
          <div class="flex items-center gap-2">
            <StatusPill :level="sg.level" />
            <span class="text-[13px] font-medium text-slate-900">{{ sg.title }}</span>
          </div>
          <p class="mt-1 text-xs text-slate-600">{{ sg.why }}</p>
          <p class="mt-1.5 text-[11px] text-slate-500">
            <span v-for="(c, i) in sg.changes" :key="c.key"><span v-if="i">, </span>{{ c.label }} <b class="text-slate-700">{{ fmtValue(c.key, c.from) }} → {{ fmtValue(c.key, c.to) }}</b></span>
          </p>
          <div class="mt-2 flex justify-end">
            <button type="button" class="btn-outline h-7 px-2.5 text-[12px]"
              :disabled="!!sending" @click="ask(sg.title, sg.changes, sg.apply)">Apply…</button>
          </div>
        </li>
      </ul>
    </section>

    <!-- Presets: several settings at once. -->
    <section class="rise card px-5 py-4" style="animation-delay: 60ms">
      <header class="-mx-5 -mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-slate-200 px-5 py-3">
        <h2 class="text-[14px] font-medium text-slate-900">Presets</h2>
        <span class="text-xs text-slate-500">several settings at once; the rest stay as they are</span>
      </header>
      <ul class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-5">
        <li v-for="p in presetCards" :key="p.key" class="flex flex-col rounded-lg border px-3 py-2.5" :class="p.active ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200'">
          <span class="text-[13px] font-medium text-slate-900">{{ p.label }}</span>
          <span class="mt-0.5 flex-1 text-xs text-slate-500">{{ p.about }}</span>
          <span class="mt-1.5 text-[11px] text-slate-500">
            <template v-if="!p.changes.length"><font-awesome-icon :icon="faCheck" class="text-emerald-500" /> in force</template>
            <template v-else>{{ p.changes.length }} change{{ p.changes.length === 1 ? '' : 's' }}: {{ p.changes.map((c) => `${c.label} ${fmtValue(c.key, c.to)}`).join(', ') }}</template>
          </span>
          <button type="button" class="mt-2 self-start btn-outline h-7 px-2.5 text-[12px]"
            :disabled="!values || !p.changes.length || !!sending" @click="ask(`Preset: ${p.label}`, p.changes, { preset: p.key })">Apply…</button>
        </li>
      </ul>
    </section>

    <!-- Every setting, by area. -->
    <section class="rise grid grid-cols-1 gap-5 xl:grid-cols-2" style="animation-delay: 90ms">
      <div v-for="a in AREAS" :key="a.key" class="card">
        <h2 class="border-b border-slate-200 px-5 py-3 text-[14px] font-medium text-slate-900">{{ a.label }}</h2>
        <ul class="divide-y divide-slate-200 px-5">
          <li v-for="s in SETTINGS.filter((x) => x.area === a.key)" :id="`set-${s.key}`" :key="s.key" class="fold py-3">
            <div class="flex items-start gap-3">
              <div class="min-w-0 flex-1">
                <p class="flex flex-wrap items-center gap-x-2 text-[13px] font-medium text-slate-900">
                  {{ s.label }}
                  <span v-if="isChanged(s.key)" class="rounded-md bg-indigo-50 px-1.5 text-[11px] font-normal text-indigo-700">changed</span>
                  <span v-if="pending[s.key] !== undefined" class="flex items-center gap-1 text-[11px] font-normal text-slate-500"><font-awesome-icon :icon="faSpinner" class="animate-spin" />sent</span>
                </p>
                <p class="mt-0.5 text-xs text-slate-500">{{ s.about }}</p>
                <p class="mt-0.5 text-[11px] text-slate-400">
                  now <b class="text-slate-600">{{ fmtValue(s.key, current(s.key)) }}</b> · default {{ fmtValue(s.key, s.def) }}
                  <button v-if="isChanged(s.key)" type="button" class="ml-1 font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50" :disabled="!!sending"
                    @click="ask(`Reset ${s.label}`, [{ key: s.key, label: s.label, from: current(s.key), to: s.def }], { reset: s.key })">reset</button>
                </p>
              </div>

              <!-- on / off -->
              <Switch
                v-if="s.type === 'boolean'"
                :modelValue="current(s.key)" :disabled="!values || !!sending"
                class="relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 disabled:opacity-50"
                :class="current(s.key) ? 'bg-indigo-500' : 'bg-slate-200'"
                @update:modelValue="(v) => ask(`${s.label} ${v ? 'on' : 'off'}`, [{ key: s.key, label: s.label, from: current(s.key), to: v }], { set: { [s.key]: v } })"
              >
                <span class="sr-only">{{ s.label }}</span>
                <span class="inline-block size-4 rounded-full bg-white shadow-sm ring-1 ring-black/5 transition-transform" :class="current(s.key) ? 'translate-x-[18px]' : 'translate-x-0.5'" />
              </Switch>

              <!-- a number -->
              <form v-else class="flex shrink-0 items-center gap-1.5" @submit.prevent="askNumber(s)">
                <input
                  v-model="draft[s.key]" type="number" :min="s.min" :max="s.max" :step="s.step" :placeholder="s.nullable ? 'default' : ''"
                  :disabled="!values || !!sending" :aria-label="s.label"
                  class="h-7 w-28 rounded-md border border-slate-200 bg-white px-2 text-right text-[13px] text-slate-900 focus:border-indigo-400 focus:outline-none disabled:opacity-50"
                />
                <button type="submit" class="btn-outline h-7 px-2.5 text-[12px]"
                  :disabled="!values || !!sending || !draftChanged(s)">Set…</button>
              </form>
            </div>
            <p v-if="fieldError[s.key]" class="mt-1 text-[11px] text-rose-600">{{ fieldError[s.key] }}</p>
          </li>
        </ul>
      </div>
    </section>

    <!-- What was changed, and when: set it beside the charts. -->
    <section class="rise card px-5 py-4" style="animation-delay: 120ms">
      <header class="-mx-5 -mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-slate-200 px-5 py-3">
        <h2 class="text-[14px] font-medium text-slate-900">Recent changes</h2>
        <span class="text-xs text-slate-500">sent from this dashboard, and setting changes typed at the game console (logged as the recorder sees them)</span>
      </header>
      <p v-if="!log.length" class="mt-2 text-[13px] text-slate-400">Nothing sent yet.</p>
      <ul v-else class="mt-2 divide-y divide-slate-200 text-[13px]">
        <li v-for="(l, i) in log" :key="i" class="flex items-center gap-3 py-1.5">
          <span class="w-32 shrink-0 font-mono text-[11px] text-slate-500">{{ fmtDateTime(l.ts) }}</span>
          <code class="min-w-0 flex-1 truncate text-xs text-slate-800">{{ l.expression }}</code>
          <span v-if="l.action === 'console'" class="text-xs font-medium text-slate-500">console</span>
          <span v-else-if="l.ok" class="text-xs font-medium text-emerald-600">sent</span>
          <span v-else class="text-xs font-medium text-rose-600" :title="l.error">failed</span>
        </li>
      </ul>
    </section>

    <!-- Confirm: exactly what will change, before anything is sent. -->
    <Transition enter-active-class="transition duration-150" enter-from-class="opacity-0 translate-y-2" leave-active-class="transition duration-100" leave-to-class="opacity-0">
      <div v-if="confirm" class="overlay fixed inset-x-0 bottom-6 z-50 mx-auto w-[min(36rem,calc(100vw-2rem))] rounded-xl p-4 !shadow-2xl" role="dialog" aria-modal="false" :aria-label="confirm.title">
        <p class="text-[14px] font-medium text-slate-900">{{ confirm.title }}</p>
        <ul class="mt-1.5 text-[13px] text-slate-600">
          <li v-for="c in confirm.changes" :key="c.key">{{ c.label }}: <b class="text-slate-900">{{ fmtValue(c.key, c.from) }} → {{ fmtValue(c.key, c.to) }}</b></li>
        </ul>
        <p class="mt-1.5 text-[11px] text-slate-500">
          Sends <code class="text-slate-700">{{ command(confirm.apply) }}</code> to the live game; it applies on the bot's next tick.
        </p>
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <button v-if="enabled" type="button" class="btn-primary h-7 px-2.5 text-[12px]" :disabled="!!sending" @click="apply">
            <font-awesome-icon v-if="sending" :icon="faSpinner" class="mr-1 animate-spin" />Apply in the game
          </button>
          <button v-else type="button" class="btn-primary h-7 px-2.5 text-[12px]" @click="copy(command(confirm.apply))">
            {{ copied ? 'Copied' : 'Copy the console command' }}
          </button>
          <button type="button" class="btn-outline h-7 px-2.5 text-[12px]" @click="confirm = null">Cancel</button>
          <span v-if="message" class="text-xs font-semibold" :class="message.error ? 'text-rose-600' : 'text-emerald-600'">{{ message.text }}</span>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import StatusPill from './StatusPill.vue';
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { Switch } from '@headlessui/vue';
import {
  faSliders, faWandMagicSparkles, faLayerGroup, faClockRotateLeft, faCircleCheck, faCircleInfo, faTriangleExclamation,
  faCircleExclamation, faSpinner, faCheck,
} from '@fortawesome/free-solid-svg-icons';
import { AREAS, SETTINGS, SETTING, PRESETS, PRESET, validate, diff, fmtValue, suggestions, command } from '../lib/strategy.js';
import { fmtInt, fmtDateTime } from '../lib/format.js';

const props = defineProps({
  data: { type: Object, required: true },
  // buildSummary() output
  summary: { type: Object, default: null },
});
const emit = defineEmits(['refresh']);

const strategy = computed(() => props.data.global?.strategy || null);
const values = computed(() => strategy.value?.values || null);
const tick = computed(() => props.data.tick || 0);
const current = (key) => (values.value ? values.value[key] : SETTING[key].def);
const isChanged = (key) => values.value && values.value[key] !== SETTING[key].def;
const changedKeys = computed(() => SETTINGS.filter((s) => isChanged(s.key)).map((s) => s.key));

const suggested = computed(() => suggestions(props.summary, values.value));
const presetCards = computed(() => PRESETS.map((p) => ({ ...p, changes: diff(p.set, values.value || Object.fromEntries(SETTINGS.map((s) => [s.key, s.def]))), active: strategy.value?.preset === p.key })));

const LEVEL = {
  critical: { box: 'border-slate-200', fg: 'text-rose-500', icon: faCircleExclamation },
  warning: { box: 'border-slate-200', fg: 'text-amber-500', icon: faTriangleExclamation },
  info: { box: 'border-slate-200', fg: 'text-slate-400', icon: faCircleInfo },
};

// ── number inputs ─────────────────────────────────────────────────────────
const draft = reactive({});
const fieldError = reactive({});
function syncDrafts() {
  for (const s of SETTINGS) if (s.type === 'number' && pending[s.key] === undefined) draft[s.key] = current(s.key) ?? '';
}
const draftChanged = (s) => String(draft[s.key] ?? '') !== String(current(s.key) ?? '');
function askNumber(s) {
  const raw = draft[s.key];
  const v = validate(s.key, raw === '' || raw === null ? null : Number(raw));
  if (v.error) { fieldError[s.key] = v.error; return; }
  fieldError[s.key] = '';
  ask(`${s.label}`, [{ key: s.key, label: s.label, from: current(s.key), to: v.value }], { set: { [s.key]: v.value } });
}

// ── confirm and send ──────────────────────────────────────────────────────
const enabled = ref(null);
const confirm = ref(null);
const sending = ref(false);
const message = ref(null);
const copied = ref(false);
const pending = reactive({});
const pendingCount = computed(() => Object.keys(pending).length);
const log = ref([]);

function ask(title, changes, apply) {
  if (!values.value) return;
  message.value = null;
  copied.value = false;
  confirm.value = { title, changes, apply };
}

function body(apply) {
  if (apply.preset) return { action: 'preset', name: apply.preset };
  if (apply.reset !== undefined) return { action: 'reset', key: apply.reset || undefined };
  const [[key, value]] = Object.entries(apply.set);
  return { action: 'set', key, value };
}

let refreshTimers = [];
async function apply() {
  const c = confirm.value;
  if (!c) return;
  sending.value = true;
  message.value = null;
  try {
    const r = await fetch('/api/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body(c.apply)) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    for (const ch of c.changes) pending[ch.key] = ch.to;
    message.value = { text: 'Sent. It shows here with the next stats frame.' };
    // The bot writes a frame every 20 ticks; ask past the API's cache twice.
    refreshTimers.push(setTimeout(() => emit('refresh'), 30_000), setTimeout(() => emit('refresh'), 90_000));
    loadLog();
    setTimeout(() => { if (confirm.value === c) confirm.value = null; }, 1500);
  } catch (e) {
    message.value = { error: true, text: e.message };
    loadLog();
  } finally {
    sending.value = false;
  }
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); copied.value = true; } catch { copied.value = false; }
}

async function loadLog() {
  try {
    const r = await fetch('/api/action?log=1&limit=20');
    const j = await r.json();
    enabled.value = !!j.enabled;
    log.value = j.log || [];
  } catch {
    enabled.value = false;
  }
}

// A sent change is done once the bot reports it.
watch(values, (v) => {
  if (v) for (const k of Object.keys(pending)) if (v[k] === pending[k]) delete pending[k];
  syncDrafts();
}, { immediate: true });

onMounted(loadLog);
onUnmounted(() => refreshTimers.forEach(clearTimeout));
</script>
