<template>
  <!-- Each room's mineral: is it mined, held, sold? A mineral nobody mines or
       a stock nobody sells is a resource not working. -->
  <Panel title="Minerals" :icon="faGem" :subtitle="subtitle">
    <template #info>
      Each owned room has one mineral. <b>Left</b> is what the deposit still holds (it refills about 50,000
      ticks after it runs dry). <b>Held</b> is that mineral in the room's storage and terminal, against the
      <b>keep</b> the bot holds back before selling (lib.market). <b>Sold</b> is credits a day from selling it,
      colony-wide. A room with an extractor and no extractor creep is not mining, unless the colony already
      holds enough of that mineral for the chain and it does not sell well (<b>enough held</b>); a stock well
      over its keep with no sales is held for nothing. Mining past the CPU and bank lines is the
      <b>Mine minerals</b> setting in Controls.
    </template>

    <p v-if="!rows.length" class="py-6 text-center text-[13px] text-slate-400">The bot reports minerals from the ECO-45 deploy on.</p>
    <div v-else class="-mx-1 overflow-x-auto px-1">
      <table class="w-full min-w-[560px] text-[13px]">
        <thead class="text-left text-[12px] text-slate-500">
          <tr>
            <th class="py-1.5 pr-3 font-normal">Room</th>
            <th class="py-1.5 pr-3 font-normal">Mineral</th>
            <th class="py-1.5 pr-3 text-right font-normal">Left</th>
            <th class="py-1.5 pr-3 text-right font-normal">Held / keep</th>
            <th class="py-1.5 pr-3 text-right font-normal">Sold</th>
            <th class="py-1.5 font-normal">State</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.name" class="cursor-pointer border-t border-slate-200 hover:bg-slate-50" @click="$emit('open', r.name)">
            <td class="font-mono text-[12.5px] py-2 pr-3 font-medium text-slate-900">{{ r.name }}</td>
            <td class="py-2 pr-3">
              <span class="inline-flex min-w-7 justify-center rounded-md border border-slate-200 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">{{ r.type }}</span>
              <span class="ml-1.5 text-xs text-slate-500">{{ r.miners ? `${r.miners} extractor${r.miners === 1 ? '' : 's'}` : '' }}</span>
            </td>
            <td class="py-2 pr-3 text-right tabular-nums" :class="r.amount ? 'text-slate-900' : 'text-slate-400'">
              {{ r.amount ? fmtCompact(r.amount) : `back in ${regenText(r.regen)}` }}
            </td>
            <td class="py-2 pr-3 text-right tabular-nums text-slate-900">
              {{ fmtCompact(r.stock) }}<span class="text-slate-400"> / {{ r.keep === null ? '?' : fmtCompact(r.keep) }}</span>
            </td>
            <td class="py-2 pr-3 text-right tabular-nums" :class="r.soldPerTick ? 'text-emerald-700' : 'text-slate-400'">
              {{ r.soldPerTick ? perDay(r.soldPerTick) : '—' }}
            </td>
            <td class="py-2">
              <span class="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium" :class="CHIP[r.level]">
                <font-awesome-icon :icon="ICON[r.level]" class="text-[9px]" />{{ r.state }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faGem, faCircleCheck, faTriangleExclamation, faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import { mineralRows } from '../lib/credits.js';
import { fmtCompact, fmtDuration } from '../lib/format.js';

const props = defineProps({
  rooms: { type: Array, default: () => [] },
  flow: { type: Object, default: null },
  tickMs: { type: Number, default: null },
});
defineEmits(['open']);

const CHIP = { good: 'bg-emerald-50 text-emerald-700', warning: 'bg-amber-50 text-amber-700', neutral: 'bg-slate-100 text-slate-600' };
const ICON = { good: faCircleCheck, warning: faTriangleExclamation, neutral: faCircleInfo };

const rows = computed(() => mineralRows(props.rooms, props.flow));
const regenText = (ticks) => (props.tickMs ? fmtDuration(ticks * props.tickMs) : `${fmtCompact(ticks)} ticks`);
const perDay = (perTick) => (props.tickMs ? `${fmtCompact((perTick * 86_400_000) / props.tickMs)}/day` : `${perTick.toFixed(2)}/t`);
const subtitle = computed(() => {
  const r = rows.value;
  if (!r.length) return 'not reported yet';
  const mining = r.filter((x) => x.miners > 0).length;
  const idle = r.filter((x) => x.level === 'warning').length;
  return `${mining} of ${r.length} mined${idle ? ` · ${idle} not working` : ''}`;
});
</script>
