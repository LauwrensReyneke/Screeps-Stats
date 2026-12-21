// Sending a strategy change to the game, from anywhere: the Controls view,
// a suggestion in the Overview's attention queue, the command palette. One
// confirm dialog (StrategyConfirm.vue, mounted once by App) shows exactly
// what will change before anything is sent.
//
// Module state, so every caller shares the dialog, the pending changes and
// the log.

import { computed, reactive, ref } from 'vue';
import { command } from '../lib/strategy.js';

const enabled = ref(null);
const confirm = ref(null);
const sending = ref(false);
const message = ref(null);
const copied = ref(false);
const pending = reactive({});
const log = ref([]);
let onSent = () => {};
let refreshTimers = [];

function body(apply) {
  if (apply.preset) return { action: 'preset', name: apply.preset };
  if (apply.reset !== undefined) return { action: 'reset', key: apply.reset || undefined };
  const [[key, value]] = Object.entries(apply.set);
  return { action: 'set', key, value };
}

/** Open the confirm dialog: { title, changes: [{ key, label, from, to }], apply }. */
function ask(title, changes, apply) {
  message.value = null;
  copied.value = false;
  confirm.value = { title, changes, apply };
}

function cancel() {
  confirm.value = null;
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
    refreshTimers.push(setTimeout(() => onSent(), 30_000), setTimeout(() => onSent(), 90_000));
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

/** A sent change is done once the bot reports it. */
function settle(values) {
  if (values) for (const k of Object.keys(pending)) if (values[k] === pending[k]) delete pending[k];
}

const pendingCount = computed(() => Object.keys(pending).length);

export function useStrategyActions({ refresh } = {}) {
  if (refresh) onSent = refresh;
  return {
    enabled, confirm, sending, message, copied, pending, pendingCount, log,
    ask, cancel, apply, copy, loadLog, settle, command,
    dispose: () => { refreshTimers.forEach(clearTimeout); refreshTimers = []; },
  };
}
