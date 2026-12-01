/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// PriceChart: candles with zoom and pan, and any of 100 indicators on top (moving averages, bands) or in a panel below
// (RSI, MACD, volume...) - for every product that shows prices. The chart engine is TradingView's lightweight-charts
// (Apache-2.0, its own chunk); the indicators are Wickline's (MIT). What a user adds and its settings stay with this
// chart in their browser (storageKey).
//   <PriceChart bars={[{time: "2026-12-01", open, high, low, close, volume}]} storageKey="crypto" />
import { useEffect, useMemo, useRef, useState } from "react";
import { INDICATORS, indicatorLabel } from "../ta/indicators.js";
import { catalogue, colorOf, compute, instance, loadPicked, points, savePicked, toBars } from "./plots.js";

const openEngine = () => import("./engine.js");
const css = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
let seq = 0;
const newId = () => `i${Date.now().toString(36)}${(seq++).toString(36)}`;

function draw(L, chart, bars, picked, ref) {
  for (const s of ref.series) { try { chart.removeSeries(s); } catch { /* gone */ } }
  ref.series = [];
  const candles = chart.addSeries(L.CandlestickSeries, { upColor: "#2EBD85", downColor: "#F6465D", borderVisible: false, wickUpColor: "#2EBD85", wickDownColor: "#F6465D" }, 0);
  candles.setData(bars.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));
  ref.series.push(candles);
  const errors = {};
  picked.forEach((inst, n) => {
    const { def, out, error } = compute(bars, inst);
    if (error) { errors[inst.id] = error; return; }
    const pane = def.overlay ? 0 : chart.panes().length;
    let first = null;
    for (const plot of def.plots) {
      const opts = { color: colorOf(plot, n), priceLineVisible: false, lastValueVisible: !def.scale && plot.type !== "dots", ...(def.scale ? { priceScaleId: def.scale } : {}) };
      const s = plot.type === "histogram" ? chart.addSeries(L.HistogramSeries, opts, pane)
        : chart.addSeries(L.LineSeries, { ...opts, lineWidth: plot.width ?? 2, ...(plot.type === "step" ? { lineType: L.LineType.WithSteps } : {}),
          ...(plot.type === "dots" ? { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 2 } : {}) }, pane);
      s.setData(points(bars, out, plot));
      ref.series.push(s);
      first ||= s;
    }
    if (def.scale === "volume") chart.priceScale("volume", 0).applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    for (const level of def.levels || []) first?.createPriceLine({ price: level, color: "#9AA4B2", lineWidth: 1, lineStyle: L.LineStyle.Dashed, axisLabelVisible: false });
    if (!def.overlay) first?.getPane?.().setStretchFactor?.(0.35);
  });
  return errors;
}

function Picker({ onPick, onClose }) {
  const [q, setQ] = useState("");
  const list = catalogue(q);
  const groups = [...new Set(list.map((x) => x.category))];
  return (
    <div className="sm-chart-pick" role="dialog" aria-label="Add an indicator">
      <input autoFocus placeholder={`Search ${Object.keys(INDICATORS).length} indicators`} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Escape" && onClose()} />
      <div className="sm-chart-list">{groups.map((g) => (
        <section key={g}><h4>{g}</h4>{list.filter((x) => x.category === g).map((x) => (
          <button key={x.type} type="button" title={x.description} onClick={() => onPick(x.type)}><b>{x.short}</b> {x.name}</button>))}</section>))}
        {list.length ? null : <p className="muted">Nothing matches.</p>}
      </div>
    </div>
  );
}

function Settings({ inst, onChange }) {
  const def = INDICATORS[inst.type];
  return (
    <span className="sm-chart-set">{(def.params || []).map((p) => (
      <label key={p.key}>{p.label}{p.type === "select" || p.options
        ? <select value={inst.params[p.key]} onChange={(e) => onChange({ ...inst.params, [p.key]: e.target.value })}>{(p.options || []).map((o) => <option key={o}>{o}</option>)}</select>
        : typeof p.def === "number" ? <input type="number" value={inst.params[p.key]} min={p.min} max={p.max} step={p.step || 1} onChange={(e) => onChange({ ...inst.params, [p.key]: Number(e.target.value) })} />
          : typeof p.def === "boolean" ? <input type="checkbox" checked={!!inst.params[p.key]} onChange={(e) => onChange({ ...inst.params, [p.key]: e.target.checked })} />
            : <input value={inst.params[p.key] ?? ""} onChange={(e) => onChange({ ...inst.params, [p.key]: e.target.value })} />}</label>))}</span>
  );
}

export function PriceChart({ bars: rows, storageKey = "default", height = 520, load = openEngine }) {
  const box = useRef(null), engine = useRef(null), ref = useRef({ series: [] });
  const bars = useMemo(() => toBars(rows), [rows]);
  const [picked, setPicked] = useState(() => loadPicked(storageKey).map(instance).filter(Boolean));
  const [open, setOpen] = useState(false), [editing, setEditing] = useState(null), [errors, setErrors] = useState({}), [state, setState] = useState("loading");
  useEffect(() => {
    let gone = false;
    load().then((L) => {
      if (gone || !box.current) return;
      const chart = L.createChart(box.current, { autoSize: true, layout: { background: { color: "transparent" }, textColor: css("--muted", "#6b7280"), panes: { separatorColor: css("--line", "#e5e7eb") } },
        grid: { vertLines: { color: css("--line", "#eef1f5") }, horzLines: { color: css("--line", "#eef1f5") } }, timeScale: { borderVisible: false }, rightPriceScale: { borderVisible: false } });
      engine.current = { L, chart };
      setState("ready");
    }).catch((err) => { if (!gone) setState(err?.message || "The chart could not open"); });
    return () => { gone = true; engine.current?.chart.remove(); engine.current = null; };
  }, []);                                                                          // eslint-disable-line react-hooks/exhaustive-deps -- one chart per mount
  useEffect(() => {
    if (state !== "ready" || !engine.current) return;
    setErrors(draw(engine.current.L, engine.current.chart, bars, picked, ref.current));
    engine.current.chart.timeScale().fitContent();
  }, [state, bars, picked]);
  const change = (list) => { setPicked(list); savePicked(storageKey, list.map(({ id, type, params }) => ({ id, type, params }))); };
  return (
    <div className="sm-chart">
      <div className="sm-chart-bar">
        <button type="button" className="btn small" onClick={() => setOpen(!open)} aria-expanded={open}>+ Indicator</button>
        {picked.map((inst) => (
          <span key={inst.id} className={`sm-chart-chip ${errors[inst.id] ? "bad" : ""}`} title={errors[inst.id] || INDICATORS[inst.type].description}>
            <button type="button" onClick={() => setEditing(editing === inst.id ? null : inst.id)}>{indicatorLabel(INDICATORS[inst.type], inst)}</button>
            <button type="button" aria-label={`Remove ${INDICATORS[inst.type].short}`} onClick={() => change(picked.filter((x) => x.id !== inst.id))}>×</button>
          </span>))}
        {editing && picked.find((x) => x.id === editing) ? <Settings inst={picked.find((x) => x.id === editing)} onChange={(params) => change(picked.map((x) => (x.id === editing ? { ...x, params } : x)))} /> : null}
      </div>
      {open ? <Picker onClose={() => setOpen(false)} onPick={(type) => { change([...picked, instance({ id: newId(), type })]); setOpen(false); }} /> : null}
      {state !== "ready" && state !== "loading" ? <p className="sm-chart-msg">{state}</p> : null}
      {bars.length ? null : <p className="sm-chart-msg muted">No prices for this one yet.</p>}
      <div ref={box} className="sm-chart-box" style={{ height }} role="img" aria-label="Price chart" />
    </div>
  );
}
