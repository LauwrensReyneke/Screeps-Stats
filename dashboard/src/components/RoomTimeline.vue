<template>
  <!-- Every owned room over the range, one small chart each, all on one scale
       for the chosen measure so the rooms compare. Each chart carries the line
       that decides something (the room's bank target, the RCL8 upgrade cap,
       the 85% spawn line), its value now and its change. Worst first; a room
       opens its detail. -->
  <Panel title="Rooms over time" :subtitle="metric.blurb">
    <template #actions>
      <TabSwitch v-model="scaleMode" label="Scale" :tabs="[{ key: 'shared', label: 'One scale' }, { key: 'own', label: 'Each room' }]" />
      <TabSwitch v-model="metricKey" label="Measure" :tabs="METRICS.map((m) => ({ key: m.key, label: m.label }))" />
    </template>

    <p v-if="cols.length < 2" class="py-8 text-center text-sm text-slate-400">Not enough history in this range yet.</p>

    <template v-else>
      <!-- Each card draws its own right and bottom hairline (clipped at the
           edge), so a part-filled last row leaves no grey gap. -->
      <ul class="grid grid-cols-1 overflow-hidden rounded-lg border border-slate-200 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <li v-for="c in cards" :key="c.name" class="-mb-px -mr-px border-b border-r border-slate-200">
          <button
            type="button" class="group block w-full px-3.5 pb-2.5 pt-3 text-left transition-colors hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-50"
            :aria-label="c.summary" :title="c.summary" @click="$emit('open', c.name)"
          >
            <span class="flex items-baseline gap-2">
              <span class="font-mono text-xs font-medium text-slate-900">{{ c.name }}</span>
              <span v-if="c.flag" class="text-2xs" :class="c.flag.tone">{{ c.flag.text }}</span>
              <span class="ml-auto text-sm font-medium text-slate-900">{{ c.nowText }}</span>
              <span v-if="c.change !== null" class="inline-flex w-14 items-center justify-end gap-0.5 text-2xs font-medium" :class="c.changeTone">
                <font-awesome-icon :icon="c.change > 0 ? faArrowUp : c.change < 0 ? faArrowDown : faMinus" class="text-[8px]" />{{ c.changeText }}
              </span>
            </span>
            <svg viewBox="0 0 100 40" preserveAspectRatio="none" class="mt-2 h-12 w-full overflow-visible" aria-hidden="true">
              <!-- stretches in deficit (bank) -->
              <rect v-for="(b, i) in c.bands" :key="`b${i}`" :x="b.x" y="0" :width="b.w" height="40" class="fill-rose-500/15" />
              <!-- the deciding line -->
              <line v-if="c.refY !== null" x1="0" x2="100" :y1="c.refY" :y2="c.refY" class="stroke-slate-400" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />
              <path v-if="metric.area && c.line" :d="monotoneArea(parsePolyline(c.line), 39)" class="fill-indigo-500/15" />
              <path v-if="c.line" :d="monotonePath(parsePolyline(c.line))" fill="none" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linejoin="round" class="stroke-indigo-500" />
            </svg>
          </button>
        </li>
      </ul>
      <p class="mt-2 flex flex-wrap justify-between gap-x-4 text-2xs text-slate-400">
        <span>{{ startText }} → {{ endText }} · {{ scaleMode === 'own' ? 'each room on its own scale, from 0 (compare the figures, not the heights)' : `one scale for every room, 0 to ${metric.format(domain[1])}` }}{{ scaleMode !== 'own' && clipped ? ` (${clipped} spike${clipped === 1 ? '' : 's'} above it clipped)` : '' }}{{ (metric.smooth || 1) > 1 ? ` · a ${metric.smooth}-point rolling average` : '' }}{{ metric.refLabel ? ` · dashed: ${metric.refLabel}` : '' }}{{ metric.key === 'stored' ? ' · red: in deficit' : '' }}</span>
        <span>{{ metric.order }}</span>
      </p>
    </template>
  </Panel>
</template>

<script setup>
import { monotonePath, monotoneArea, parsePolyline } from '../lib/smooth.js';
import { computed } from 'vue';
import { faArrowUp, faArrowDown, faMinus } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import TabSwitch from './TabSwitch.vue';
import { fmtCompact, fmtTime, fmtDateTime } from '../lib/format.js';
import { usePref } from '../lib/prefs.js';
import { bankOf, bankTargetOf, atCap, RCL8_CAP } from '../lib/derive.js';

const props = defineProps({
  rooms: { type: Array, default: () => [] },
  roomSeries: { type: Object, default: () => ({}) },
});
defineEmits(['open']);


// Each measure: how to read a point, its deciding line, which way is good, and
// how to rank rooms (worst first). Bank change (per-point, mostly noise) and
// spawn fill (an instant at sample time) are gone: the change over the range
// is on every card, and spawns busy says whether a room can spawn faster.
const METRICS = [
  {
    key: 'stored', label: 'Bank', area: true, upGood: true, smooth: 1,
    blurb: 'Storage and terminal energy in each room, against its bank target',
    refLabel: 'each room\'s bank target', order: 'furthest under its target first',
    value: bankOf, format: (v) => fmtCompact(v),
    ref: bankTargetOf,
    rank: (c) => c.now / (c.ref || 1),
    flag: (c) => (c.ref && c.now < c.ref ? { text: 'under target', tone: 'text-amber-700' } : null),
  },
  {
    key: 'upgrade', label: 'Upgrade', area: false, upGood: true, smooth: 5,
    blurb: 'Energy a tick into each controller',
    refLabel: `the RCL8 cap of ${RCL8_CAP}`, order: 'RCL8 rooms furthest under the cap first',
    value: (p) => Number(p.upgrade_per_tick) || 0, format: (v) => `${(+v).toFixed(1)}/t`,
    ref: (r) => (r.rcl >= 8 ? RCL8_CAP : null),
    rank: (c) => (c.ref ? c.recent / c.ref : 2),
    flag: (c) => (c.ref && !atCap(c.recent) ? { text: 'under the cap', tone: 'text-amber-700' } : null),
  },
  {
    key: 'busy', label: 'Spawns busy', area: false, upGood: null, smooth: 5,
    blurb: 'Share of spawn time spent spawning: near the line, a room cannot spawn any faster',
    refLabel: '85%, spawning flat out', order: 'busiest first', fixed: [0, 1],
    value: (p) => (p.spawn_busy === null || p.spawn_busy === undefined ? null : Number(p.spawn_busy)), format: (v) => `${Math.round(v * 100)}%`,
    ref: () => 0.85,
    rank: (c) => -c.recent,
    flag: (c) => (c.recent >= 0.85 ? { text: 'flat out', tone: 'text-amber-700' } : null),
  },
  {
    key: 'uptime', label: 'Upgrader time', area: false, upGood: true, smooth: 5,
    blurb: 'Share of upgrader time spent upgrading (the rest is waiting, fetching or walking)',
    refLabel: '85% upgrading', order: 'least time upgrading first', fixed: [0, 1],
    value: (p) => {
      const m = p.upgraders;
      if (!m) return null;
      const all = Object.values(m).reduce((s, v) => s + (Number(v) || 0), 0);
      return all > 0 ? (Number(m.upgrade) || 0) / all : 0;
    },
    format: (v) => `${Math.round(v * 100)}%`,
    ref: () => 0.85,
    rank: (c) => c.recent,
    flag: (c) => (c.recent < 0.6 ? { text: 'mostly not upgrading', tone: 'text-amber-700' } : null),
  },
  {
    key: 'cpu', label: 'CPU', area: false, upGood: false, smooth: 5,
    blurb: 'CPU each room cost, by its creeps and structures',
    refLabel: 'the colony\'s median room', order: 'costliest first',
    value: (p) => Number(p.room_cpu) || 0, format: (v) => (+v).toFixed(2),
    ref: null,
    rank: (c) => -c.recent,
    flag: () => null,
  },
];
// An old saved choice (bank change, spawn fill) falls back to the bank.
const metricKey = usePref('roomTimeline', 'stored');
const metric = computed(() => METRICS.find((m) => m.key === metricKey.value) || METRICS[0]);
// One scale compares rooms; each room's own shows the shape of a small
// room's line, flattened under a big room's on one scale (a 50K target took
// the shared bank scale to 91K, 2026-12-21).
const scaleMode = usePref('roomTimeline.scale', 'shared');

const owned = computed(() => props.rooms.filter((r) => r.owned));

// The time buckets any room has, in order (the API buckets every room on the
// same boundaries), so every card shares one time axis.
const cols = computed(() => {
  const seen = new Map();
  for (const r of owned.value) {
    for (const p of props.roomSeries[r.name] || []) {
      const k = Number(p.bucket ?? p.ts);
      if (!seen.has(k)) seen.set(k, Number(p.ts));
    }
  }
  return [...seen.entries()].sort((a, b) => a[0] - b[0]).map(([k, ts]) => ({ key: k, ts }));
});
const fmtAt = (ts) => {
  const c = cols.value;
  const span = c.length > 1 ? c.at(-1).ts - c[0].ts : 0;
  return (span > 36 * 3_600_000 ? fmtDateTime : fmtTime)(ts);
};
const startText = computed(() => (cols.value.length ? fmtAt(cols.value[0].ts) : ''));
const endText = computed(() => (cols.value.length ? fmtAt(cols.value.at(-1).ts) : ''));

// Each room's values on the shared buckets (null where it has no point).
const seriesOf = (r) => {
  const by = new Map((props.roomSeries[r.name] || []).map((p) => [Number(p.bucket ?? p.ts), p]));
  return cols.value.map((c) => {
    const p = by.get(c.key);
    if (!p) return { v: null, p: null };
    const v = metric.value.value(p);
    return { v: Number.isFinite(v) ? v : null, p };
  });
};
// A sampled rate (upgrade, spawns busy, upgrader time, CPU) is near-instant
// at each point and jumps between 0 and its peak: drawn as a rolling mean of
// the last `smooth` points, so a habit shows rather than the sampling.
function smoothed(s, k) {
  if (k <= 1) return s;
  return s.map((p, i) => {
    if (p.v === null) return p;
    const win = s.slice(Math.max(0, i - k + 1), i + 1).map((x) => x.v).filter((v) => v !== null);
    return { ...p, v: win.reduce((a, b) => a + b, 0) / win.length };
  });
}

// One scale for every room: 0 to the highest value or deciding line.
const raw = computed(() => owned.value.map((r) => ({ r, s: smoothed(seriesOf(r), metric.value.smooth || 1), ref: metric.value.ref ? metric.value.ref(r) : null })));
const medianCpu = computed(() => {
  const v = owned.value.map((r) => Number(r.cpuTotal) || 0).filter((x) => x > 0).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : null;
});
const domain = computed(() => {
  if (metric.value.fixed) return metric.value.fixed;
  // The 95th percentile of every room's values (and the deciding lines), so a
  // few spikes do not flatten every other room; what is above is clipped.
  const vals = raw.value.flatMap((x) => x.s.map((p) => p.v).filter((v) => v !== null)).sort((a, b) => a - b);
  const p95 = vals.length ? vals[Math.min(vals.length - 1, Math.floor(vals.length * 0.95))] : 0;
  const refs = raw.value.map((x) => x.ref ?? 0);
  return [0, Math.max(1e-6, p95, ...refs) * 1.1];
});

const clipped = computed(() => (metric.value.fixed ? 0 : raw.value.reduce((n, x) => n + x.s.filter((p) => p.v !== null && p.v > domain.value[1]).length, 0)));

const cards = computed(() => {
  const [sharedLo, sharedHi] = domain.value;
  const n = cols.value.length;
  const xAt = (i) => (n > 1 ? (i / (n - 1)) * 100 : 50);
  const m = metric.value;
  return raw.value.map(({ r, s, ref: own }) => {
    const ref = m.key === 'cpu' ? medianCpu.value : own;
    // This room's scale: its own values and its deciding line, from 0.
    let lo = sharedLo;
    let hi = sharedHi;
    if (scaleMode.value === 'own' && !m.fixed) {
      const mine = s.map((p) => p.v).filter((v) => v !== null);
      lo = 0;
      hi = Math.max(1e-6, ...mine, ref ?? 0) * 1.1;
    }
    const yAt = (v) => 39 - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo || 1)) * 37;
    const pts = s.map((p, i) => (p.v === null ? null : [xAt(i), yAt(p.v)])).filter(Boolean);
    const vals = s.map((p) => p.v).filter((v) => v !== null);
    const now = vals.at(-1) ?? 0;
    // The rate a room holds over its last few points (one frame reads 0 while
    // a creep is replaced).
    const tail = vals.slice(-6);
    const recent = tail.length ? tail.reduce((a, b) => a + b, 0) / tail.length : 0;
    // The last fifth of the range against the first, as the other panels do.
    const fifth = Math.max(1, Math.round(vals.length / 5));
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const change = vals.length > 1 ? mean(vals.slice(-fifth)) - mean(vals.slice(0, fifth)) : null;
    const bands = [];
    if (m.key === 'stored') {
      let start = null;
      s.forEach((p, i) => {
        const short = p.p && (p.p.policy === 'deficit' || p.p.policy === 'bootstrap');
        if (short && start === null) start = i;
        if ((!short || i === s.length - 1) && start !== null) {
          const end = short ? i : i - 1;
          bands.push({ x: xAt(start), w: Math.max(0.8, xAt(end) - xAt(start)) });
          start = null;
        }
      });
    }
    const line = pts.length > 1 ? pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ') : null;
    const good = m.upGood;
    const card = {
      name: r.name, line, bands, now, recent, ref, change,
      refY: ref === null || ref === undefined ? null : yAt(ref),
      nowText: m.format(m.key === 'stored' ? now : recent),
      changeText: change === null ? '' : m.key === 'stored' ? fmtCompact(Math.round(Math.abs(change))) : m.format(Math.abs(change)),
      changeTone: change === null || Math.abs(change) < (sharedHi - sharedLo) * 0.02 || good === null ? 'text-slate-400' : (change > 0) === good ? 'text-emerald-600' : 'text-rose-600',
    };
    card.flag = m.flag(card);
    card.summary = `${r.name}: ${m.label.toLowerCase()} ${card.nowText}${change !== null ? `, ${change >= 0 ? 'up' : 'down'} ${card.changeText} over the range` : ''}${ref ? `; ${m.refLabel} ${m.format(ref)}` : ''}. Open its detail`;
    return card;
  }).sort((a, b) => m.rank(a) - m.rank(b) || a.name.localeCompare(b.name));
});

</script>
