<template>
  <!-- Act: the bot's strategy settings, and whether past changes helped. -->
  <ControlsView :data="colony.scoped.value" :summary="status.colonySummary.value" />
  <ChangeImpact id="sec-impact" class="fold" :impacts="colony.impactData.value" />
</template>

<script setup>
import ControlsView from '../components/ControlsView.vue';
import ChangeImpact from '../components/ChangeImpact.vue';
import { useColony } from '../composables/context.js';

const { colony, status } = useColony();
</script>
