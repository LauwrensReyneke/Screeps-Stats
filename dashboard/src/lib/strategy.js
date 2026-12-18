// The bot's strategy settings (bot lib.strategy, OPS-01), as the dashboard
// and the API know them: what each one does, its range, the presets, and
// which change the colony's state calls for. /api/action validates against
// this list before anything is sent to the game; the bot checks again.

export const AREAS = [
  { key: 'cpu', label: 'CPU' },
  { key: 'energy', label: 'Energy and GCL' },
  { key: 'credits', label: 'Credits and market' },
  { key: 'growth', label: 'Expansion and migration' },
];

export const SETTINGS = [
  {
    key: 'cpuTarget', area: 'cpu', label: 'CPU target', type: 'number', min: 10, max: 30, step: 0.5, def: null, nullable: true,
    unit: 'CPU', nullText: '90% of the limit',
    about: 'Average CPU under which remote creeps spawn; new remote operations start 0.5 below it.',
  },
  { key: 'remote', area: 'cpu', label: 'Remote mining', type: 'boolean', def: true,
    about: 'Start remote mining and spawn its miners, reservers and scouts. Off: haulers finish what is already mined.' },
  { key: 'pixels', area: 'cpu', label: 'Pixels', type: 'boolean', def: true,
    about: 'Turn a full bucket into a pixel (only under 85% of the limit). Off: the bucket is kept for spikes.' },
  { key: 'bankTarget', area: 'energy', label: 'Bank per room', type: 'number', min: 0, max: 300000, step: 5000, def: 10000, unit: 'energy',
    about: 'What each room banks before its surplus goes to upgrading. Lower pushes GCL; higher builds a buffer.' },
  { key: 'boostTarget', area: 'energy', label: 'Boost stock target', type: 'number', min: 0, max: 20000, step: 500, def: 5000, unit: 'GH2O + GH',
    about: 'What the boost chain makes before it stops. 0 stops new production; boosts on hand still ship.' },
  { key: 'buying', area: 'credits', label: 'Market buying', type: 'boolean', def: true,
    about: 'Buy chain minerals, upgrade boosts and energy. Off: nothing is bought.' },
  { key: 'creditReserve', area: 'credits', label: 'Credit reserve', type: 'number', min: 0, max: 1e9, step: 1e6, def: 1e6, unit: 'credits',
    about: 'Credits never spent buying, whatever is bought.' },
  { key: 'energyBuyAbove', area: 'credits', label: 'Buy energy above', type: 'number', min: 0, max: 1e10, step: 1e7, def: 1.5e8, unit: 'credits',
    about: 'Energy is bought only while credits are above this.' },
  { key: 'mineMinerals', area: 'credits', label: 'Mine minerals', type: 'boolean', def: true,
    about: 'Mine every mineral the chain or the market wants, whatever CPU and bank (about 0.7 CPU and 2 energy a tick each). Off: only with CPU under 18 and the bank at its target.' },
  { key: 'expansion', area: 'growth', label: 'Claim new rooms', type: 'boolean', def: true,
    about: 'Claim the next room when GCL allows. Off: it is still scouted and chosen, but no claimer goes.' },
  { key: 'layoutAuto', area: 'growth', label: 'Automatic rebuilds', type: 'boolean', def: false,
    about: 'Roll the modular rebuild out by itself, cheapest room first. Off: each room starts by hand.' },
  { key: 'layoutWave', area: 'growth', label: 'Rooms rebuilt at once', type: 'number', min: 1, max: 5, step: 1, def: 1, integer: true, unit: 'rooms',
    about: 'How many rooms the automatic rollout rebuilds at the same time.' },
];
export const SETTING = Object.fromEntries(SETTINGS.map((s) => [s.key, s]));

// The same presets as the bot's (lib.strategy PRESETS).
export const PRESETS = [
  { key: 'saveCpu', label: 'Save CPU', about: 'CPU over its limit: no new remote mining, keep the bucket, no claims, no automatic rebuilds, mine only with CPU to spare.',
    set: { remote: false, pixels: false, expansion: false, layoutAuto: false, mineMinerals: false } },
  { key: 'pushGcl', label: 'Push GCL', about: 'Everything to the controllers: bank less, make more boosts, keep buying.',
    set: { bankTarget: 5000, boostTarget: 8000, buying: true } },
  { key: 'bankEnergy', label: 'Bank energy', about: 'Build a buffer: bank 50K a room before upgrading, no automatic rebuilds.',
    set: { bankTarget: 50000, layoutAuto: false } },
  { key: 'saveCredits', label: 'Save credits', about: 'Credits falling: buy nothing, and keep 20M whatever happens.',
    set: { buying: false, creditReserve: 20000000 } },
  { key: 'defaults', label: 'Defaults', about: 'Every setting back to its default.', set: null },
];
export const PRESET = Object.fromEntries(PRESETS.map((p) => [p.key, p]));

/** A value for a setting, checked: { value } or { error }. */
export function validate(key, value) {
  const s = SETTING[key];
  if (!s) return { error: `unknown setting ${key}` };
  if (value === null || value === undefined) return s.nullable ? { value: null } : { error: `${key} needs a value` };
  if (s.type === 'boolean') return typeof value === 'boolean' ? { value } : { error: `${key} is true or false` };
  if (typeof value === 'boolean' || value === '' || !Number.isFinite(Number(value))) return { error: `${key} is a number` };
  const n = Number(value);
  if (n < s.min || n > s.max) return { error: `${key} must be between ${s.min} and ${s.max}` };
  return { value: s.integer ? Math.round(n) : n };
}

/** What a preset (or a set of changes) would change from the current values. */
export function diff(changes, values) {
  const target = changes === null ? Object.fromEntries(SETTINGS.map((s) => [s.key, s.def])) : changes;
  return Object.entries(target)
    .filter(([k, v]) => SETTING[k] && values && values[k] !== v)
    .map(([k, v]) => ({ key: k, label: SETTING[k].label, from: values ? values[k] : undefined, to: v }));
}

export function fmtValue(key, v) {
  const s = SETTING[key];
  if (!s) return String(v);
  if (v === null || v === undefined) return s.nullText || '—';
  if (s.type === 'boolean') return v ? 'on' : 'off';
  const n = Number(v);
  const text = Math.abs(n) >= 1e4 ? new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n) : String(n);
  return s.unit === 'CPU' ? `${text} CPU` : text;
}

/**
 * The changes the colony's state calls for, most urgent first, each with the
 * reason in numbers and what applying it changes. Built on /api/summary's
 * object, so the dashboard and an agent get the same advice.
 *
 * @param {object} s       buildSummary() output
 * @param {object} values  the bot's settings now (global.strategy.values)
 * @returns {{ id, level, title, why, apply: { preset?: string, set?: object }, changes: object[] }[]}
 */
export function suggestions(s, values) {
  if (!s || !values) return [];
  const out = [];
  const v = values;
  const cpu = s.vitals.cpu;
  const add = (o) => {
    const changes = diff(o.apply.preset ? PRESET[o.apply.preset].set : o.apply.set, v);
    if (changes.length) out.push({ ...o, changes });
  };

  // CPU over its limit, the bucket going: stop what grows CPU.
  if (cpu.average > cpu.limit) {
    add({
      id: 'saveCpu', level: 'critical', title: 'Save CPU',
      why: `CPU averages ${cpu.average} against a limit of ${cpu.limit}, bucket ${cpu.bucket}${cpu.bucketChange !== null ? ` (${cpu.bucketChange >= 0 ? '+' : ''}${cpu.bucketChange} over ${s.range})` : ''}. Remote mining, claims and rebuilds all add creeps.`,
      apply: { preset: 'saveCpu' },
    });
  } else if (cpu.average > cpu.target && v.remote) {
    add({
      id: 'cpuTarget', level: 'warning', title: 'Lower the CPU target',
      why: `CPU ${cpu.average} is over its ${cpu.target} target: a lower target stands remote mining down sooner.`,
      apply: { set: { cpuTarget: Math.max(10, Math.floor((cpu.target - 1) * 2) / 2) } },
    });
  }
  // Room to spare: put the CPU to work again.
  if (cpu.average < cpu.target - 1.5 && cpu.bucket >= 9000) {
    if (!v.remote) add({ id: 'remoteOn', level: 'info', title: 'Remote mining back on', why: `CPU ${cpu.average} is well under its ${cpu.target} target with a full bucket.`, apply: { set: { remote: true } } });
    if (!v.pixels) add({ id: 'pixelsOn', level: 'info', title: 'Pixels back on', why: `A full bucket (${cpu.bucket}) with CPU at ${cpu.average}: it is being thrown away.`, apply: { set: { pixels: true } } });
  }

  // Credits running toward the reserve.
  const cr = s.vitals.credits;
  if (cr.daysToReserve !== null && cr.daysToReserve < 14 && v.buying) {
    add({
      id: 'saveCredits', level: cr.daysToReserve < 7 ? 'critical' : 'warning', title: 'Save credits',
      why: `Credits fall ${Math.round(-cr.perDay / 1e5) / 10}M a day and reach the reserve in ${cr.daysToReserve} days. Buying is what spends them: with it off, the boost chain runs on the minerals it holds.`,
      apply: { preset: 'saveCredits' },
    });
  }

  // Energy: rooms short of a buffer, or a buffer that holds GCL back.
  const e = s.vitals.energy;
  if (e) {
    if (e.roomsShort.length >= 2 && v.bankTarget <= 10000) {
      add({
        id: 'bankEnergy', level: 'warning', title: 'Bank energy',
        why: `${e.roomsShort.length} rooms short of a buffer (${e.roomsShort.join(', ')}); stores ${e.bankedPerTick >= 0 ? '+' : ''}${e.bankedPerTick} a tick.`,
        apply: { preset: 'bankEnergy' },
      });
    } else if (e.roomsShort.length <= 1 && e.underCap.length >= 3 && v.bankTarget >= 10000 && cpu.average <= cpu.limit) {
      add({
        id: 'pushGcl', level: 'info', title: 'Push GCL',
        why: `${e.underCap.length} RCL8 rooms upgrade under the 15 cap while they hold their ${Math.round(v.bankTarget / 1000)}K bank; banking less moves that energy to the controllers.`,
        apply: { preset: 'pushGcl' },
      });
    }
  }

  // A free GCL slot with claims off.
  if (s.vitals.rooms.cap > s.vitals.rooms.owned && !v.expansion && cpu.average <= cpu.target) {
    add({ id: 'expansionOn', level: 'info', title: 'Claim the next room', why: `GCL ${s.vitals.gcl.level} allows ${s.vitals.rooms.cap - s.vitals.rooms.owned} more room${s.vitals.rooms.cap - s.vitals.rooms.owned === 1 ? '' : 's'}.`, apply: { set: { expansion: true } } });
  }

  const order = { critical: 0, warning: 1, info: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

/** The console command a change sends (for copying when actions are off). */
export function command(apply) {
  if (apply.preset) return `strategy.preset('${apply.preset}')`;
  if (apply.reset !== undefined) return apply.reset ? `strategy.reset('${apply.reset}')` : 'strategy.reset()';
  const [[k, val]] = Object.entries(apply.set);
  return `strategy.set('${k}', ${JSON.stringify(val)})`;
}
