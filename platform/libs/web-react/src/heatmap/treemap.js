/*
 * From Wickline (https://github.com/grepx-support/wickline), public/js/heatmap.js (the squarified treemap and the
 * colour scale), MIT License, Copyright (c) 2026 Wickline contributors - see THIRD_PARTY_NOTICES.md.
 */
/**
 * Squarified treemap (Bruls, Huizing & van Wijk): lays out values (largest first works best) in a
 * rectangle as tiles close to square. Returns [{ x, y, w, h }] in the same order as values.
 */
export function squarify(values, x, y, w, h) {
  const n = values.length;
  const out = new Array(n);
  const total = values.reduce((s, v) => s + Math.max(0, v), 0);
  if (!n || total <= 0 || w <= 0 || h <= 0) return values.map(() => ({ x, y, w: 0, h: 0 }));
  const areas = values.map((v) => (Math.max(0, v) / total) * w * h);
  const rect = { x, y, w, h };
  // The worst (largest) aspect ratio of a row of areas laid along a side of this length.
  const worst = (sum, min, max, side) => {
    const s2 = sum * sum, side2 = side * side;
    return Math.max((side2 * max) / s2, s2 / (side2 * min));
  };
  let i = 0;
  while (i < n) {
    const side = Math.min(rect.w, rect.h);
    let j = i, sum = 0, min = Infinity, max = 0, best = Infinity;
    while (j < n) {
      const a = areas[j];
      const r = worst(sum + a, Math.min(min, a), Math.max(max, a), side);
      if (j > i && r > best) break; // adding this tile makes the row worse: start a new row
      best = r; sum += a; min = Math.min(min, a); max = Math.max(max, a); j++;
    }
    if (rect.w >= rect.h) {
      // A column on the left of the remaining space.
      const cw = sum / rect.h || 0;
      let yy = rect.y;
      for (let k = i; k < j; k++) { const hh = cw ? areas[k] / cw : 0; out[k] = { x: rect.x, y: yy, w: cw, h: hh }; yy += hh; }
      rect.x += cw; rect.w -= cw;
    } else {
      // A row along the top.
      const rh = sum / rect.w || 0;
      let xx = rect.x;
      for (let k = i; k < j; k++) { const ww = rh ? areas[k] / rh : 0; out[k] = { x: xx, y: rect.y, w: ww, h: rh }; xx += ww; }
      rect.y += rh; rect.h -= rh;
    }
    i = j;
  }
  return out;
}

// Red to grey to green, like most market maps.
const STOPS = [[-1, [246, 53, 56]], [-0.66, [191, 64, 69]], [-0.33, [139, 68, 78]], [0, [65, 69, 84]],
  [0.33, [53, 118, 78]], [0.66, [47, 158, 79]], [1, [48, 204, 90]]];
/** The tile colour for a change of v% when ±max% is the strongest colour (null: no data). */
export function heatColor(v, max) {
  if (v == null || !Number.isFinite(v)) return 'rgb(46, 48, 56)';
  const t = Math.max(-1, Math.min(1, v / max));
  for (let k = 1; k < STOPS.length; k++) {
    const [t1, c1] = STOPS[k];
    if (t <= t1) {
      const [t0, c0] = STOPS[k - 1];
      const f = (t - t0) / (t1 - t0);
      return `rgb(${c0.map((c, i) => Math.round(c + (c1[i] - c) * f)).join(', ')})`;
    }
  }
  return `rgb(${STOPS.at(-1)[1].join(', ')})`;
}

