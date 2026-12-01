/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The drawing tools beside a chart: pick a tool (trend line, ray, channel, horizontal / vertical lines, rectangle, text,
// Fibonacci, measure, long / short position, anchored VWAP, arrows), the colour of the selected drawing, magnet, undo /
// redo, delete, clear all.
import { useState } from "react";
import { DRAW_COLORS, MAGNET_MODES, TOOLS } from "./drawings.js";

/** \`layer\`: the chart's DrawingLayer; the chart re-renders this when the layer reports a change. */
export function DrawToolbar({ layer }) {
  const [, tick] = useState(0);
  const refresh = () => tick((n) => n + 1);
  if (!layer) return null;
  const sel = layer.selected;
  return (
    <div className="sm-draw" role="toolbar" aria-label="Drawing tools">
      {Object.entries(TOOLS).map(([id, t]) => (
        <button key={id} type="button" className={layer.tool === id ? "on" : ""} aria-pressed={layer.tool === id} title={t.label}
          onClick={() => { layer.setTool(id); refresh(); }}>{t.label}</button>))}
      <span className="sm-draw-sep" />
      {sel ? DRAW_COLORS.map((c) => <button key={c} type="button" className="sm-draw-color" style={{ background: c }} aria-label={`Colour ${c}`} onClick={() => { layer.updateSelected({ color: c }); refresh(); }} />) : null}
      <label className="small">Magnet<select value={layer.magnet} onChange={(e) => { layer.setMagnet(e.target.value); refresh(); }}>{MAGNET_MODES.map((m) => <option key={m}>{m}</option>)}</select></label>
      <button type="button" onClick={() => { layer.undo(); refresh(); }} aria-label="Undo drawing">↶</button>
      <button type="button" onClick={() => { layer.redo(); refresh(); }} aria-label="Redo drawing">↷</button>
      <button type="button" disabled={!sel} onClick={() => { layer.deleteSelected(); refresh(); }}>Delete</button>
      <button type="button" onClick={() => { layer.clearAll(); refresh(); }}>Clear all</button>
    </div>
  );
}
