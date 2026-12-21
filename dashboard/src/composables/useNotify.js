// Browser notifications: an alert that turns to Act while the tab is
// elsewhere. Off until asked for; what is on screen when turned on is not
// news, only what turns to Act from then.

import { computed, ref, watch } from 'vue';
import { notifySupported, notifyPermission, askPermission, newCritical, show } from '../lib/notify.js';
import { usePref } from '../lib/prefs.js';

export function useNotify(status, { onOpen }) {
  const notifyOn = usePref('notify', false);
  const permission = ref(notifyPermission());
  const state = computed(() => {
    if (!notifySupported()) return 'unsupported';
    if (permission.value === 'denied') return 'blocked';
    return notifyOn.value && permission.value === 'granted' ? 'on' : 'off';
  });
  async function toggle() {
    if (state.value === 'on') { notifyOn.value = false; return; }
    permission.value = await askPermission();
    if (permission.value !== 'granted') return;
    notifyOn.value = true;
    newCritical(status.alerts.value);
  }
  watch(status.alerts, (list) => {
    if (state.value !== 'on') return;
    for (const a of newCritical(list).slice(0, 3)) show(a, onOpen);
  });
  return { state, toggle };
}
