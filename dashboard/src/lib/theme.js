// Light / dark: follows the system unless the header toggle chose one.
// The choice is remembered; `isDark` is what charts and components read.

import { computed, ref, watch } from 'vue';
import { usePref } from './prefs.js';

const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const systemDark = ref(!!media?.matches);
media?.addEventListener?.('change', (e) => { systemDark.value = e.matches; });

/** 'system' | 'light' | 'dark' */
export const themePref = usePref('theme', 'system');
export const isDark = computed(() => (themePref.value === 'system' ? systemDark.value : themePref.value === 'dark'));

function apply(dark) {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#09090b' : '#fafafa');
}
apply(isDark.value);
watch(isDark, apply);

/** Cycle system -> light -> dark -> system. */
export function cycleTheme() {
  themePref.value = { system: 'light', light: 'dark', dark: 'system' }[themePref.value] || 'system';
}
