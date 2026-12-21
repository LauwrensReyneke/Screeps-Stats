// Number and time formatting shared by every panel and by /api/summary.
//
// Missing is not zero: a value that was not reported (null, undefined, NaN,
// an empty string) prints as an em dash, so an unreported figure never reads
// as a real 0. Call sites pass the value as it is, without `|| 0`.
//
// One locale for numbers and times alike, so a figure reads the same on every
// machine (and in the agent summary).

// 'en' for numbers: 1.2K and 20.3M in every browser (en-GB writes 1.2k).
// Times in the same locale on a 24-hour clock.
export const LOCALE = 'en';
export const DASH = '—';

/** A finite number, or null when the value was not reported. */
export function numOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

const compactFmt = new Map();
function compactOf(digits) {
  if (!compactFmt.has(digits)) {
    compactFmt.set(digits, new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: digits }));
  }
  return compactFmt.get(digits);
}

/** 1,234,567 */
export function fmtInt(value) {
  const n = numOrNull(value);
  return n === null ? DASH : Math.round(n).toLocaleString(LOCALE);
}

/** 1.2M, 34.5K */
export function fmtCompact(value, digits = 1) {
  const n = numOrNull(value);
  return n === null ? DASH : compactOf(digits).format(n);
}

/** 12.35 */
export function fmtFixed(value, digits = 2) {
  const n = numOrNull(value);
  return n === null ? DASH : n.toFixed(digits);
}

/** A share (0-1) as a percentage: 0.4567 -> "46%". */
export function fmtPct(share, digits = 0) {
  const n = numOrNull(share);
  return n === null ? DASH : `${(n * 100).toFixed(digits)}%`;
}

/** A rate: 12.3/t (unit "/t" by default). */
export function fmtRate(value, { digits = 1, unit = '/t' } = {}) {
  const n = numOrNull(value);
  return n === null ? DASH : `${n.toFixed(digits)}${unit}`;
}

/**
 * Credits: compact on a tile (20.3M), with the whole figure for a title or
 * tooltip (fmtCreditsFull). Credits come with thousandths; whole credits are
 * what decides anything.
 */
export function fmtCredits(value) {
  const n = numOrNull(value);
  if (n === null) return DASH;
  return Math.abs(n) < 10_000 ? fmtInt(n) : fmtCompact(n, 2);
}
export function fmtCreditsFull(value) {
  return fmtInt(value);
}

/** +1.2K, −340, ±0 */
export function fmtSigned(value, formatter = fmtCompact) {
  const n = numOrNull(value);
  if (n === null) return DASH;
  return `${n > 0 ? '+' : n < 0 ? '−' : '±'}${formatter(Math.abs(n))}`;
}

export function fmtBytes(bytes) {
  const n = numOrNull(bytes);
  if (n === null) return DASH;
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${Math.round(n)} B`;
}

/** "3d 4h", "5h 20m", "12m" — the two largest units. */
export function fmtDuration(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return DASH;
  const m = Math.round(ms / 60000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${mm}m`;
  return `${mm}m`;
}

/** How long ago, short: "12s", "4m", "2h", "3d". */
export function fmtAgo(ms) {
  if (!Number.isFinite(ms)) return DASH;
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86_400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86_400)}d`;
}

export function fmtTime(ts) {
  if (!Number.isFinite(Number(ts))) return DASH;
  return new Date(Number(ts)).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

export function fmtDateTime(ts) {
  if (!Number.isFinite(Number(ts))) return DASH;
  return new Date(Number(ts)).toLocaleString(LOCALE, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}
