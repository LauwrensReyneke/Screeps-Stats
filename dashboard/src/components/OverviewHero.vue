<template>
  <section class="hero card relative overflow-hidden px-6 py-5">
    <div class="pointer-events-none absolute inset-0 hero-glow"></div>
    <div class="relative grid gap-6 lg:grid-cols-[1.25fr_1fr]">
      <!-- Where GCL stands -->
      <div class="min-w-0">
        <p class="text-sm font-semibold text-slate-500">Global control level</p>
        <div class="mt-1 flex items-baseline gap-3">
          <span class="text-5xl font-extrabold leading-none tracking-tight text-slate-900">{{ level }}</span>
          <span class="text-lg font-bold text-slate-400">→ {{ level + 1 }}</span>
          <span class="ml-auto text-2xl font-extrabold tabular-nums text-indigo-600">{{ pct.toFixed(1) }}%</span>
        </div>
        <div class="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
          <div class="bar h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" :style="{ width: `${pct}%` }"></div>
        </div>
        <p class="mt-3 text-[15px] leading-relaxed text-slate-600">
          <template v-if="eta">
            Next level in <b class="text-slate-900">{{ fmtDuration(eta.msLeft) }}</b>
            <span v-if="eta.perHour"> at <b class="text-slate-900">{{ fmtCompact(eta.perHour) }}</b> progress an hour</span>.
          </template>
          <template v-else>Measuring the rate…</template>
          <span class="text-slate-400"> {{ fmtCompact(progress) }} of {{ fmtCompact(total) }}.</span>
        </p>
      </div>

      <!-- The one thing to know -->
      <div class="flex min-w-0 flex-col justify-between gap-4 rounded-2xl border border-slate-200/70 bg-slate-50/70 px-4 py-3.5">
        <div v-if="lever">
          <p class="text-xs font-bold uppercase tracking-wider text-indigo-500">Biggest lever now</p>
          <p class="mt-1 text-[15px] font-bold leading-snug text-slate-900">{{ lever.title }}</p>
          <p class="mt-0.5 text-sm text-slate-500">{{ lever.detail }}</p>
        </div>
        <MeterList :rows="glance" />
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { fmtCompact, fmtDuration } from '../lib/format.js';
import { limitingFactors } from '../lib/derive.js';
import MeterList from './MeterList.vue';

const props = defineProps({
  data: { type: Object, required: true },
  eta: { type: Object, default: null },
  cpu: { type: Number, default: null },
  cpuTarget: { type: Number, default: 18 },
  cpuLimit: { type: Number, default: 20 },
});

const gcl = computed(() => props.data.global?.gcl || {});
const level = computed(() => gcl.value.level || 0);
const progress = computed(() => gcl.value.progress || 0);
const total = computed(() => gcl.value.progressTotal || 0);
const pct = computed(() => (total.value ? Math.min(100, (progress.value / total.value) * 100) : 0));

const factors = computed(() => limitingFactors(props.data));
const lever = computed(() => factors.value[0] || null);

const glance = computed(() => {
  const owned = (props.data.rooms || []).filter((r) => r.owned);
  const work = owned.reduce((n, r) => n + (r.upgradeWork || 0), 0);
  const boosted = owned.reduce((n, r) => n + (r.boostedWork || 0), 0);
  const share = work ? boosted / work : 0;
  const buffered = owned.filter((r) => r.policy === 'normal' || r.policy === 'surplus').length;
  const cpu = props.cpu ?? 0;
  return [
    {
      key: 'boost', label: 'Boosted', sub: 'upgrader WORK',
      value: boosted, max: Math.max(1, work), display: `${boosted} / ${work}`,
      status: share >= 0.5 ? 'good' : share >= 0.25 ? 'warning' : 'critical',
      title: `${Math.round(share * 100)}% of upgrader WORK boosted`,
    },
    {
      key: 'buffer', label: 'Buffered', sub: 'rooms over 20K',
      value: buffered, max: Math.max(1, owned.length), display: `${buffered} / ${owned.length}`,
      status: owned.length - buffered >= 5 ? 'critical' : owned.length - buffered >= 2 ? 'warning' : 'good',
      title: 'Rooms whose storage and terminal hold 20K or more (not in deficit)',
    },
    {
      key: 'cpu', label: 'CPU', sub: `target ${props.cpuTarget}`,
      value: cpu, max: props.cpuLimit, display: cpu.toFixed(1),
      status: cpu > props.cpuLimit ? 'critical' : cpu > props.cpuTarget ? 'warning' : 'good',
      markers: [{ at: props.cpuTarget, label: `target ${props.cpuTarget}` }],
      title: `CPU ${cpu.toFixed(1)} of ${props.cpuLimit}`,
    },
  ];
});
</script>

<style scoped>
.hero-glow {
  background:
    radial-gradient(60% 120% at 0% 0%, rgb(var(--c-indigo-500) / 0.10), transparent 60%),
    radial-gradient(50% 100% at 100% 0%, rgb(var(--c-violet-500) / 0.08), transparent 60%);
}
.bar {
  transition: width 700ms cubic-bezier(0.22, 1, 0.36, 1);
}
</style>
