// Axis bounds that hold still. A chart's y-axis fitted to its data moves with
// every refresh (a balance up by 3 credits gives a new max), and new options
// make ApexCharts redraw the whole chart. Rounded out to a "nice" step (1, 2,
// 2.5 or 5 times a power of ten, about a quarter of the span), the bounds only
// change when the data crosses a step.

const NICE = [1, 2, 2.5, 5, 10];

/** A round step near span / ticks. */
export function niceStep(span, ticks = 4) {
  if (!(span > 0)) return 1;
  const raw = span / ticks;
  const pow = 10 ** Math.floor(Math.log10(raw));
  return NICE.find((n) => n * pow >= raw) * pow;
}

/**
 * Bounds for values: from zero when the data comes within half its top of it
 * (or fromZero says so), else fitted with a margin; both ends on the step.
 * @returns {{ min: number, max: number, step: number }}
 */
export function niceBounds(values, { fromZero, ticks = 4 } = {}) {
  const v = (values || []).filter(Number.isFinite);
  if (!v.length) return { min: 0, max: 1, step: 0.25 };
  let lo = Math.min(...v);
  let hi = Math.max(...v);
  const zero = fromZero ?? (lo >= 0 && lo <= hi * 0.5);
  if (zero && lo >= 0) lo = 0;
  if (hi === lo) { hi += Math.abs(hi) * 0.1 || 1; if (!zero) lo -= Math.abs(lo) * 0.1 || 1; }
  const pad = zero ? 0 : (hi - lo) * 0.08;
  const step = niceStep(hi - lo + pad * 2, ticks);
  const min = zero && lo >= 0 ? 0 : Math.floor((lo - pad) / step) * step;
  const max = Math.ceil((hi + (zero ? (hi - lo) * 0.04 : pad)) / step) * step;
  return { min, max: max > min ? max : min + step, step };
}
