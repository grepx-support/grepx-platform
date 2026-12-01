/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// PriceChart: candles with zoom and pan; 100+ indicators and the user's own scripts on the price or in panels below; a
// strategy script backtests and shows its trades on the candles and its report underneath - for every product and every
// asset class that has prices. Engine: lightweight-charts (own chunk). What a user adds stays with this chart in their
// browser (storageKey); `library` ({list, save, remove}) is where the product keeps the team's saved scripts.
//   <PriceChart bars={[{time: "2026-12-01", open, high, low, close, volume}]} storageKey="crypto" library={scriptsOf(sea)} />
import { useEffect, useMemo, useRef, useState } from "react";
import { INDICATORS, indicatorLabel } from "../ta/indicators.js";
import { runScript } from "../script/client.js";
import { ScriptPanel } from "../script/ScriptPanel.jsx";
import { draw } from "./draw.js";
import { IndicatorPicker } from "./IndicatorPicker.jsx";
import { indicatorLayer, scriptLayer } from "./layers.js";
import { ParamFields } from "./ParamFields.jsx";
import { instance, loadPicked, savePicked, toBars } from "./plots.js";
import { StrategyReport } from "./StrategyReport.jsx";

const openEngine = () => import("./engine.js");
const css = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
let seq = 0;
const newId = () => `i${Date.now().toString(36)}${(seq++).toString(36)}`;
const restore = (x) => (x.type === "script" ? x : instance(x));
const labelOf = (inst, results) => (inst.type === "script" ? results[inst.id]?.result?.meta.short || inst.script.name : indicatorLabel(INDICATORS[inst.type], inst));

function useEngine(box, load) {
  const engine = useRef(null);
  const [state, setState] = useState("loading");
  useEffect(() => {
    let gone = false;
    load().then((L) => {
      if (gone || !box.current) return;
      const chart = L.createChart(box.current, { autoSize: true, layout: { background: { color: "transparent" }, textColor: css("--muted", "#6b7280"), panes: { separatorColor: css("--line", "#e5e7eb") } },
        grid: { vertLines: { color: css("--line", "#eef1f5") }, horzLines: { color: css("--line", "#eef1f5") } }, timeScale: { borderVisible: false }, rightPriceScale: { borderVisible: false } });
      engine.current = { L, chart, made: [] };
      setState("ready");
    }).catch((err) => { if (!gone) setState(err?.message || "The chart could not open"); });
    return () => { gone = true; engine.current?.chart.remove(); engine.current = null; };
  }, []);                                                                          // eslint-disable-line react-hooks/exhaustive-deps -- one chart per mount
  return [engine, state];
}

/** Runs each script on the chart when the bars or its code / inputs change: {id: {result} | {error}}. */
function useScriptResults(bars, picked, run) {
  const [results, setResults] = useState({});
  const scripts = picked.filter((x) => x.type === "script");
  const key = JSON.stringify(scripts.map((s) => [s.id, s.script.code, s.inputs]));
  useEffect(() => {
    let gone = false;
    for (const s of scripts) {
      run({ code: s.script.code, bars, inputs: s.inputs || {} })
        .then((result) => !gone && setResults((r) => ({ ...r, [s.id]: { result } })))
        .catch((error) => !gone && setResults((r) => ({ ...r, [s.id]: { error } })));
    }
    return () => { gone = true; };
  }, [bars, key]);                                                                 // eslint-disable-line react-hooks/exhaustive-deps
  return results;
}

export function PriceChart({ bars: rows, storageKey = "default", height = 520, library = null, load = openEngine, run = runScript, editorLoad }) {
  const box = useRef(null);
  const bars = useMemo(() => toBars(rows), [rows]);
  const [engine, state] = useEngine(box, load);
  const [picked, setPicked] = useState(() => loadPicked(storageKey).map(restore).filter(Boolean));
  const [panel, setPanel] = useState(null), [editing, setEditing] = useState(null);
  const results = useScriptResults(bars, picked, run);
  const layers = useMemo(() => picked.map((inst, n) => (inst.type === "script"
    ? (results[inst.id]?.result ? scriptLayer(inst.id, results[inst.id].result, bars) : { id: inst.id, error: results[inst.id]?.error?.message || "running" })
    : indicatorLayer(bars, inst, n))), [picked, results, bars]);
  useEffect(() => {
    if (state !== "ready" || !engine.current) return;
    const e = engine.current;
    e.made = draw(e.L, e.chart, bars, layers, e.made);
    e.chart.timeScale().fitContent();
  }, [state, bars, layers, engine]);
  const change = (list) => { setPicked(list); savePicked(storageKey, list.map(({ id, type, params, script, inputs }) => ({ id, type, params, script, inputs }))); };
  const runOnChart = (script) => {
    const at = picked.findIndex((x) => x.type === "script" && x.script.name === script.name);
    const inst = { id: at >= 0 ? picked[at].id : newId(), type: "script", script: { id: script.id, name: script.name, code: script.code }, inputs: at >= 0 ? picked[at].inputs : {} };
    change(at >= 0 ? picked.map((x, i) => (i === at ? inst : x)) : [...picked, inst]);
    setPanel({ kind: "script", for: inst.id });
  };
  const strategy = picked.map((x) => ({ x, r: results[x.id]?.result })).find(({ r }) => r?.strategy);
  const errorOf = (id) => results[id]?.error;
  const edited = picked.find((x) => x.id === editing);
  const dateOf = (i) => (bars[i] ? new Date(bars[i].time * 1000).toISOString().slice(0, 10) : "");
  return (
    <div className="sm-chart">
      <div className="sm-chart-bar">
        <button type="button" className="btn small" onClick={() => setPanel(panel?.kind === "pick" ? null : { kind: "pick" })} aria-expanded={panel?.kind === "pick"}>+ Indicator</button>
        <button type="button" className="btn small" onClick={() => setPanel(panel?.kind === "script" ? null : { kind: "script" })} aria-expanded={panel?.kind === "script"}>{"</>"} Scripts</button>
        {picked.map((inst) => (
          <span key={inst.id} className={`sm-chart-chip ${errorOf(inst.id) ? "bad" : ""}`} title={errorOf(inst.id)?.message || (INDICATORS[inst.type]?.description ?? "Your script")}>
            <button type="button" onClick={() => setEditing(editing === inst.id ? null : inst.id)}>{labelOf(inst, results)}</button>
            <button type="button" aria-label={`Remove ${labelOf(inst, results)}`} onClick={() => change(picked.filter((x) => x.id !== inst.id))}>×</button>
          </span>))}
        {edited ? <ParamFields specs={edited.type === "script" ? results[edited.id]?.result?.inputs : INDICATORS[edited.type].params}
          values={edited.type === "script" ? edited.inputs : edited.params}
          onChange={(v) => change(picked.map((x) => (x.id === editing ? (x.type === "script" ? { ...x, inputs: v } : { ...x, params: v }) : x)))} /> : null}
      </div>
      {panel?.kind === "pick" ? <IndicatorPicker onClose={() => setPanel(null)} onPick={(type) => { change([...picked, instance({ id: newId(), type })]); setPanel(null); }} /> : null}
      {panel?.kind === "script" ? <ScriptPanel library={library} error={panel.for ? errorOf(panel.for) : null} onRun={runOnChart} onClose={() => setPanel(null)} editorLoad={editorLoad} /> : null}
      {state !== "ready" && state !== "loading" ? <p className="sm-chart-msg">{state}</p> : null}
      {bars.length ? null : <p className="sm-chart-msg muted">No prices for this one yet.</p>}
      <div ref={box} className="sm-chart-box" style={{ height }} role="img" aria-label="Price chart" />
      {strategy ? <StrategyReport name={strategy.r.meta.name} report={strategy.r.strategy} dateOf={dateOf} /> : null}
    </div>
  );
}
