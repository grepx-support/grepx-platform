/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Mouse and keys for the drawing tools on a chart (from Wickline's chart-view.js event wiring, MIT): clicks place points,
// a press on a drawing drags it (the chart does not pan meanwhile), double-click opens a drawing's points, the crosshair
// shows the line being drawn, Delete / Esc / Ctrl+Z / Ctrl+Y act on drawings. -> a function that removes the listeners.

/** (x, y) of a mouse event in the price pane, or null outside it. */
export function paneCoords(chart, host, e, outside = false) {
  const pane = chart.panes()[0], el = pane?.getHTMLElement?.();
  if (!el) return null;
  const x = e.clientX - host.getBoundingClientRect().left, y = e.clientY - el.getBoundingClientRect().top;
  if (!outside && !(x >= 0 && x <= chart.timeScale().width() && y >= 0 && y <= pane.getHeight())) return null;
  return { x, y };
}

export function bindDrawing(chart, host, layer, { onPoints } = {}) {
  let down = null;
  const at = (e, outside) => paneCoords(chart, host, e, outside);
  const press = (e) => {
    down = { x: e.clientX, y: e.clientY };
    if (e.button !== 0) return;
    const p = at(e);
    if (!p || !layer.beginDrag(p.x, p.y)) return;
    chart.applyOptions({ handleScroll: false, handleScale: false });
    const move = (ev) => { const q = at(ev, true); if (q) layer.dragMove(q.x, q.y, ev.shiftKey); };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      layer.endDrag();
      chart.applyOptions({ handleScroll: true, handleScale: true });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const click = (e) => {
    const start = down;
    down = null;
    if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 4) return;
    layer.handleClick({ point: at(e), shift: e.shiftKey });
  };
  const dbl = (e) => {
    const p = at(e);
    if (!p || layer.tool !== "cursor") return;
    const id = layer.hitTest(p.x, p.y);
    if (!id) return;
    e.preventDefault();
    layer.select(id);
    onPoints?.(layer.selected, { x: e.clientX, y: e.clientY });
  };
  const keys = (e) => {
    if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if ((e.key === "Delete" || e.key === "Backspace") && layer.selected) { e.preventDefault(); layer.deleteSelected(); }
    else if (e.key === "Escape") layer.cancel();
    else if (ctrl && k === "z" && !e.shiftKey) { e.preventDefault(); layer.undo(); }
    else if (ctrl && (k === "y" || (k === "z" && e.shiftKey))) { e.preventDefault(); layer.redo(); }
  };
  const moved = (param) => { if (param.sourceEvent) layer.handleMove(param); };
  host.addEventListener("pointerdown", press, true);
  host.addEventListener("click", click, true);
  host.addEventListener("dblclick", dbl);
  host.addEventListener("keydown", keys);
  chart.subscribeCrosshairMove(moved);
  return () => {
    host.removeEventListener("pointerdown", press, true);
    host.removeEventListener("click", click, true);
    host.removeEventListener("dblclick", dbl);
    host.removeEventListener("keydown", keys);
    chart.unsubscribeCrosshairMove(moved);
  };
}
