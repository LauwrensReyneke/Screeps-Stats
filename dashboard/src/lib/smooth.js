// Smooth lines that never invent values. A plain spline (ApexCharts' 'smooth')
// overshoots: it bends past the points, so a level drawn through 0 dips below
// it and a peak rises above what was measured. Monotone cubic interpolation
// (Fritsch-Carlson) curves between the points but stays within each pair's
// range, so every bump on the line is in the data. ApexCharts draws its
// charts this way ('monotoneCubic', lib/apex.js); this does the same for the
// small SVG lines drawn by hand (sparklines, small multiples).

/**
 * Tangents at each point, limited so the curve between two points never
 * leaves their range (Fritsch-Carlson).
 * @param {[number, number][]} pts  x ascending
 */
export function monotoneTangents(pts) {
  const n = pts.length;
  const d = [];
  const m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0];
    d.push(dx === 0 ? 0 : (pts[i + 1][1] - pts[i][1]) / dx);
  }
  if (n < 2) return m;
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    // A turning point (or a flat side) is flat there: no overshoot.
    m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  }
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return m;
}

const f = (v) => (Math.round(v * 100) / 100).toString();

/**
 * An SVG path through the points, smoothed without overshoot.
 * @param {[number, number][]} pts  x ascending
 * @returns {string} the path's d, or '' for fewer than two points
 */
export function monotonePath(pts) {
  const p = (pts || []).filter((q) => Number.isFinite(q[0]) && Number.isFinite(q[1]));
  if (p.length < 2) return '';
  if (p.length === 2) return `M${f(p[0][0])},${f(p[0][1])}L${f(p[1][0])},${f(p[1][1])}`;
  const m = monotoneTangents(p);
  let out = `M${f(p[0][0])},${f(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const [x0, y0] = p[i];
    const [x1, y1] = p[i + 1];
    const h = (x1 - x0) / 3;
    out += `C${f(x0 + h)},${f(y0 + m[i] * h)} ${f(x1 - h)},${f(y1 - m[i + 1] * h)} ${f(x1)},${f(y1)}`;
  }
  return out;
}

/** The same curve closed down to a baseline, for a filled area under it. */
export function monotoneArea(pts, baseY) {
  const line = monotonePath(pts);
  if (!line) return '';
  const p = pts.filter((q) => Number.isFinite(q[0]) && Number.isFinite(q[1]));
  return `${line}L${f(p.at(-1)[0])},${f(baseY)}L${f(p[0][0])},${f(baseY)}Z`;
}

/** Parse an SVG polyline's "x,y x,y ..." into points. */
export function parsePolyline(str) {
  return String(str || '').trim().split(/\s+/).map((pair) => pair.split(',').map(Number)).filter((q) => q.length === 2);
}
