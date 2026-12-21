<template>
  <div v-if="error" class="card px-5 py-4 text-sm" role="alert">
    <p class="font-medium text-rose-600">{{ name ? `${name} hit an error and stopped drawing.` : 'This view hit an error and stopped drawing.' }}</p>
    <p class="mt-1 font-mono text-xs text-slate-500">{{ error }}</p>
    <p class="mt-1 text-xs text-slate-500">The rest of the page keeps updating.</p>
    <button type="button" class="btn-outline mt-3" @click="error = null">Try again</button>
  </div>
  <slot v-else />
</template>

<script setup>
// Contains a failure to one view. Without it, an exception while a component
// renders leaves Vue's DOM half-patched and the whole page stops updating
// ("Cannot set properties of null (setting '__vnode')").
import { onErrorCaptured, ref } from 'vue';

defineProps({ name: { type: String, default: '' } });
const error = ref(null);
onErrorCaptured((err) => {
  console.error('[dashboard] view error:', err);
  error.value = err && err.message ? err.message : String(err);
  return false;
});
</script>
