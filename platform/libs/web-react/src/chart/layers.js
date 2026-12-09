/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// What a chart draws on top of the candles, one shape for every kind: a layer = {id, overlay, plots, out, levels, markers,
// error}. Built-in indicators and user scripts both become layers, so drawing (draw.js) knows nothing about where a layer
// came from. Pure and tested.
import { colorOf, compute } from "./plots.js";

/** A picked indicator -> a layer (its n-th place on the chart picks "auto" colours). */
export function indicatorLayer(bars, inst, n) {
  const { def, out, error } = compute(bars, inst);
  if (error) return { id: inst.id, error };
  return { id: inst.id, overlay: !!def.overlay, scale: def.scale, out, levels: def.levels || [], markers: [],
    plots: def.plots.map((p) => ({ key: p.key, title: p.title, type: p.type, width: p.width, color: colorOf(p, n), colorFn: p.colorFn })) };
}

const SHAPE = { arrowUp: "arrowUp", arrowDown: "arrowDown", circle: "circle", square: "square" };

/** A script's checked result (script/sanitize.js) -> a layer; its markers and a strategy's fills as chart markers. */
export function scriptLayer(id, result, bars) {
  const out = Object.fromEntries(result.plots.map((p) => [p.key, Array.from(p.values)]));
  const markers = result.markers.map((m) => ({ time: bars[m.i]?.time, position: m.position, shape: SHAPE[m.shape] || "circle", color: m.color, text: m.text }));
  for (const m of result.strategy?.markers || []) {
    const buy = (m.kind === "entry") === (m.side === "long");
    markers.push({ time: bars[m.i]?.time, position: buy ? "belowBar" : "aboveBar", shape: buy ? "arrowUp" : "arrowDown", color: buy ? "#2EBD85" : "#F6465D",
      text: m.kind === "entry" ? (m.id || (buy ? "Buy" : "Sell")) : (m.reason || "Exit") });
  }
  return { id, overlay: result.meta.overlay, out, levels: result.hlines.map((h) => h.price), name: result.meta.name,
    markers: markers.filter((m) => m.time !== undefined).sort((a, b) => a.time - b.time),
    plots: result.plots.map((p) => ({ key: p.key, title: p.title, type: p.type, width: p.width, color: p.color,
      colorFn: p.colors ? (i) => p.colors[i] || p.color : undefined })) };
}
