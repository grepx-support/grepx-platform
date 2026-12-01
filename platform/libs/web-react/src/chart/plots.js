/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// What the price chart draws, pure and tested: a sea's daily bars as chart bars (time in UTC seconds), the indicators
// picked (kept per chart in the browser), and an indicator's result as the points of each of its lines / bars.
import { INDICATORS, PALETTE, defaultParams } from "../ta/indicators.js";

/** [{time: "YYYY-MM-DD", open, high, low, close, volume}] -> chart bars, oldest first, without bars that have no close. */
export function toBars(rows = []) {
  return rows.filter((r) => Number.isFinite(r.close)).map((r) => ({
    time: Math.floor(Date.parse(`${String(r.time).slice(0, 10)}T00:00:00Z`) / 1000),
    open: r.open ?? r.close, high: r.high ?? r.close, low: r.low ?? r.close, close: r.close, volume: r.volume ?? 0,
  })).sort((a, b) => a.time - b.time);
}

export const DEFAULT = [{ id: "i0", type: "volume" }, { id: "i1", type: "sma", params: { length: 50, source: "close" } }, { id: "i2", type: "rsi" }];

/** An indicator the user picked, with its defaults filled in; null when the type is unknown. */
export function instance(inst) {
  const def = INDICATORS[inst?.type];
  return def ? { ...inst, params: { ...defaultParams(inst.type), ...(inst.params || {}) } } : null;
}

/** The colour of a plot: its own, or the next of the palette for "auto" (the n-th indicator on the chart). */
export const colorOf = (plot, n) => (plot.color && plot.color !== "auto" ? plot.color : PALETTE[n % PALETTE.length]);

/** An indicator's output for one plot -> chart points ({time} alone = a gap). */
export function points(bars, out, plot) {
  return bars.map((b, i) => {
    const v = out[plot.key]?.[i];
    if (!Number.isFinite(v)) return { time: b.time };
    const p = { time: b.time, value: v };
    if (plot.colorFn) p.color = plot.colorFn(i, out, bars, plot.key);
    return p;
  });
}

/** Run an indicator over the bars: {def, out} or {error}. */
export function compute(bars, inst) {
  const def = INDICATORS[inst.type];
  try { return { def, out: def.calc(bars, inst.params, { tfSec: 86400 }) }; } catch (err) { return { def, error: err?.message || String(err) }; }
}

/** The indicators to pick from: [{type, name, short, category, description}] by category, filtered by `q`. */
export function catalogue(q = "") {
  const s = q.trim().toLowerCase();
  return Object.entries(INDICATORS).map(([type, d]) => ({ type, name: d.name, short: d.short, category: d.category, description: d.description }))
    .filter((x) => !s || `${x.name} ${x.short} ${x.category}`.toLowerCase().includes(s));
}

const KEY = "grepx.chart.indicators.";
export function loadPicked(key, store = globalThis.localStorage) {
  try { const v = JSON.parse(store?.getItem(KEY + key) || "null"); return Array.isArray(v) ? v : DEFAULT; } catch { return DEFAULT; }
}
export function savePicked(key, list, store = globalThis.localStorage) {
  try { store?.setItem(KEY + key, JSON.stringify(list)); } catch { /* kept for this visit */ }
}
