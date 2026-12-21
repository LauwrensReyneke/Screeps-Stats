<template>
  <!-- Act: each room's modular plan, the migration onto it, and the
       rebuild commands. -->
  <MigrationTracker
    :report="status.migration.value" :allControl="layoutView?.allControl || null"
    @toggle-all="layoutView?.toggleAll()" @open="(n) => (route.room = n)"
  />
  <LayoutView ref="layoutView" :rooms="colony.rooms.value" :layout="colony.data.value.global?.layout || null" :focus="focus" @refresh="colony.refresh({ force: true })" @select="(n) => (route.room = n)" />
</template>

<script setup>
import { computed, ref } from 'vue';
import MigrationTracker from '../components/MigrationTracker.vue';
import LayoutView from '../components/LayoutView.vue';
import { useColony } from '../composables/context.js';

const { colony, status, route } = useColony();
const layoutView = ref(null);
// The room in the URL (#layout/W57S27) is the one the map shows.
const focus = computed(() => (route.room ? { name: route.room } : null));
</script>
