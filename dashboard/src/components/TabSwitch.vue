<template>
  <TabGroup :selectedIndex="index" @change="(i) => $emit('update:modelValue', tabs[i].key)">
    <TabList class="flex h-7 items-center rounded-md border border-slate-200 p-0.5">
      <Tab v-for="t in tabs" :key="t.key" v-slot="{ selected }" as="template">
        <button
          type="button"
          class="h-full rounded-[4px] px-2 text-[12px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
          :class="selected ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900'"
        >{{ t.label }}</button>
      </Tab>
    </TabList>
  </TabGroup>
</template>

<script setup>
import { computed } from 'vue';
import { TabGroup, TabList, Tab } from '@headlessui/vue';

const props = defineProps({
  tabs: { type: Array, required: true },
  modelValue: { type: String, required: true },
});
defineEmits(['update:modelValue']);

const index = computed(() => Math.max(0, props.tabs.findIndex((t) => t.key === props.modelValue)));
</script>
