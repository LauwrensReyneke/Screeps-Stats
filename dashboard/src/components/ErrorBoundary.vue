<template>
  <div v-if="error" class="card px-5 py-4 text-[13px]">
    <p class="font-medium text-rose-600">This view hit an error and stopped drawing.</p>
    <p class="mt-1 text-xs text-slate-500">{{ error }}</p>
    <button type="button" class="mt-3 rounded-md bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200" @click="error = null">Try again</button>
  </div>
  <slot v-else />
</template>

<script setup>
// Contains a failure to one view. Without it, an exception while a component
// renders leaves Vue's DOM half-patched and the whole page stops updating
// ("Cannot set properties of null (setting '__vnode')").
import { onErrorCaptured, ref } from 'vue';

const error = ref(null);
onErrorCaptured((err) => {
  console.error('[dashboard] view error:', err);
  error.value = err && err.message ? err.message : String(err);
  return false;
});
</script>
