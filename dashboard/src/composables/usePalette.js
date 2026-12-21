// Search (Cmd+K): every view, section, room, setting, suggestion and action.
// Built only while the palette is open.

import { computed } from 'vue';
import {
  faMicrochip, faBolt, faTableCells, faArrowTrendUp, faSliders, faRulerCombined, faHouse, faDoorOpen,
  faRotateRight, faClock, faToggleOn,
} from '@fortawesome/free-solid-svg-icons';
import { roomHealth } from '../lib/health.js';
import { SETTINGS as STRATEGY_SETTINGS } from '../lib/strategy.js';
import { RANGES } from './useColonyData.js';

export const SECTION_LABELS = {
  'sec-table': ['rooms', 'Every room (table)'], 'sec-explore': ['rooms', 'Map, trends, upgraders and value'],
  'sec-gcl': ['growth', 'GCL push'], 'sec-chem': ['growth', 'Boost chemistry'], 'sec-power': ['growth', 'Power'], 'sec-colonies': ['growth', 'Colonisation'],
  'sec-energy': ['economy', 'Where the energy goes'], 'sec-waste-energy': ['economy', 'Energy lost (waste)'], 'sec-credits': ['economy', 'Where the credits go'],
  'sec-minerals': ['economy', 'Minerals'], 'sec-policy': ['economy', 'Room policy'], 'sec-buffers': ['economy', 'Buffers'],
  'sec-remote': ['economy', 'Remote mining'], 'sec-colony': ['economy', 'Colony over time'],
  'sec-sysover': ['systems', 'Systems overview'], 'sec-cpu': ['systems', 'CPU'], 'sec-cpumap': ['systems', 'Where CPU went, over time'],
  'sec-waste-cpu': ['systems', 'CPU lost (waste)'], 'sec-branches': ['systems', 'Creep logic by branch (deploys)'],
  'sec-size': ['systems', 'Memory, creeps and CPU a creep over time'], 'sec-intents': ['systems', 'Intents and logic by role'], 'sec-memory': ['systems', 'Memory'],
  'sec-impact': ['controls', 'Did it help?'],
  'sec-mig': ['layout', 'Migration'], 'sec-left': ['layout', 'What is left to move'], 'sec-migtime': ['layout', 'Migration over time'], 'sec-map': ['layout', 'Room map'],
};
const VIEW_ICON = { overview: faHouse, rooms: faTableCells, growth: faArrowTrendUp, economy: faBolt, systems: faMicrochip, controls: faSliders, layout: faRulerCombined };

export function usePalette({ views, colony, status, summaries, go, goTo, openRoom, openPlan }) {
  return computed(() => {
    const items = [];
    views.forEach((v, i) => items.push({
      id: `view-${v.key}`, kind: 'view', label: v.label, sub: summaries.previewFor(v.key)?.headline || v.blurb, icon: VIEW_ICON[v.key] || faHouse,
      status: status.tabStatus.value[v.key]?.level, keywords: `${v.title} key ${i + 1} ${v.group || ''}`, top: true, run: () => go(v.key),
    }));
    for (const [id, [v, label]] of Object.entries(SECTION_LABELS)) {
      items.push({ id: `sec-${id}`, kind: 'section', label, sub: views.find((x) => x.key === v)?.label, icon: faDoorOpen, keywords: id.includes('waste') ? 'waste lost leak' : '', run: () => goTo(v, id) });
    }
    for (const r of colony.rooms.value) {
      const h = r.owned ? roomHealth(r, colony.roomSeries.value[r.name]) : null;
      items.push({
        id: `room-${r.name}`, kind: 'room', label: r.name, icon: faTableCells, status: h?.level,
        sub: r.owned ? `RCL ${r.rcl} · ${h.reasons[0]?.text || 'healthy'}` : 'remote or scouted room',
        keywords: `${r.policy || ''} ${r.gclFocus ? 'gcl focus' : ''}`, top: h && h.level !== 'good', run: () => openRoom(r.name),
      });
      if (r.owned && r.layout) items.push({ id: `plan-${r.name}`, kind: 'plan', label: `${r.name} plan and map`, icon: faRulerCombined, keywords: 'layout rebuild migration', run: () => openPlan(r.name) });
    }
    for (const st of STRATEGY_SETTINGS) {
      items.push({ id: `set-${st.key}`, kind: 'setting', label: st.label, sub: st.about, icon: faToggleOn, keywords: `${st.key} strategy control`, run: () => goTo('controls', `set-${st.key}`) });
    }
    items.push(
      { id: 'act-refresh', kind: 'action', label: 'Refresh now', icon: faRotateRight, keywords: 'reload update', run: () => colony.refresh({ force: true }) },
      { id: 'act-seen', kind: 'action', label: 'Mark changes as seen', icon: faClock, keywords: 'since last looked', run: status.markSeen },
      ...RANGES.map((r) => ({ id: `range-${r.key}`, kind: 'range', label: `Range: ${r.label}`, icon: faClock, keywords: 'time history', run: () => { colony.range.value = r.key; } })),
    );
    for (const a of status.advice.value) items.push({ id: `adv-${a.id}`, kind: 'suggestion', label: a.title, sub: a.why, icon: faSliders, status: a.level === 'info' ? null : a.level, top: true, run: () => go('controls') });
    return items;
  });
}
