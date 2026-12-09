/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// PriceChart: candles with zoom and pan; 100+ indicators and the user's own scripts on the price or in panels below; a
// strategy script backtests and shows its trades on the candles and its report underneath; 18 drawing tools (kept per
// instrument, drawKey); bar replay with paper trading (one simulated account per user); alerts - for every product and every
// asset class that has prices. Engine: lightweight-charts (own chunk). What a user adds stays with this chart in their
// browser (storageKey); `library`, `layouts` and `alerts` ({list, save, remove}) are where the product keeps the team's
// saved scripts, chart layouts and alerts (`where` = {asset_class, instrument} for an alert).
//   <PriceChart bars={[{time: "2026-12-01", open, high, low, close, volume}]} storageKey="crypto" library={scriptsOf(sea)} />
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../kit.jsx";
import { INDICATORS, indicatorLabel } from "../ta/indicators.js";
import { runScript } from "../script/client.js";
import { ScriptPanel } from "../script/ScriptPanel.jsx";
import { candleSeries, draw } from "./draw.js";
import { DrawingLayer } from "../draw/drawings.js";
import { bindDrawing } from "../draw/input.js";
import { DrawToolbar } from "../draw/DrawToolbar.jsx";
import { IndicatorPicker } from "./IndicatorPicker.jsx";
import { LayoutMenu } from "./LayoutMenu.jsx";
import { AlertPanel } from "./AlertPanel.jsx";
import { ReplayBar } from "./ReplayBar.jsx";
import { useReplay } from "./useReplay.js";
import { PaperPanel } from "../paper/PaperPanel.jsx";
import { fillMarkers, loadAccount, saveAccount } from "../paper/store.js";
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

/** The chart, its candles and its drawing layer - made once per mount; \`changed\` is called when drawings change. */
function useEngine(box, load, changed) {
  const engine = useRef(null);
  const [state, setState] = useState("loading");
  useEffect(() => {
    let gone = false, unbind = () => {};
    load().then((L) => {
      if (gone || !box.current) return;
      const chart = L.createChart(box.current, { autoSize: true, layout: { background: { color: "transparent" }, textColor: css("--muted", "#6b7280"), panes: { separatorColor: css("--line", "#e5e7eb") } },
        grid: { vertLines: { color: css("--line", "#eef1f5") }, horzLines: { color: css("--line", "#eef1f5") } }, timeScale: { borderVisible: false }, rightPriceScale: { borderVisible: false } });
      const candles = candleSeries(L, chart);
      const layer = new DrawingLayer({ formatPrice: (v) => v.toFixed(2), onToolChange: changed, onSelect: changed, onHistoryChange: changed, theme: { bg: "#ffffff", text: "#1f2937" } });
      candles.attachPrimitive(layer);
      unbind = bindDrawing(chart, box.current, layer);
      engine.current = { L, chart, candles, layer, drawn: { made: [], markers: null } };
      setState("ready");
    }).catch((err) => { if (!gone) setState(err?.message || "The chart could not open"); });
    return () => { gone = true; unbind(); engine.current?.chart.remove(); engine.current = null; };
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

export function PriceChart({ bars: rows, storageKey = "default", drawKey = storageKey, height = 520, library = null, community = null, layouts = null, alerts = null, where = null, load = openEngine, run = runScript, editorLoad }) {
  const box = useRef(null);
  const all = useMemo(() => toBars(rows), [rows]);
  const [account] = useState(loadAccount);
  const [, setPaperTick] = useState(0);
  const paperChanged = () => { saveAccount(account); setPaperTick((n) => n + 1); };
  const replay = useReplay(all.length, (i) => { if (account.hasWork(drawKey)) { account.bar(drawKey, all[i], all[i].time); paperChanged(); } });
  const bars = useMemo(() => (replay.on ? all.slice(0, replay.idx + 1) : all), [all, replay.on, replay.idx]);
  const [, setDrawTick] = useState(0);
  const [engine, state] = useEngine(box, load, () => setDrawTick((n) => n + 1));
  const [picked, setPicked] = useState(() => loadPicked(storageKey).map(restore).filter(Boolean));
  const [panel, setPanel] = useState(null), [editing, setEditing] = useState(null);
  const results = useScriptResults(bars, picked, run);
  const fills = fillMarkers(account, drawKey);
  const fillKey = fills.length;
  const layers = useMemo(() => [...picked.map((inst, n) => (inst.type === "script"
    ? (results[inst.id]?.result ? scriptLayer(inst.id, results[inst.id].result, bars) : { id: inst.id, error: results[inst.id]?.error?.message || "running" })
    : indicatorLayer(bars, inst, n))), { id: "paper", overlay: true, plots: [], out: {}, levels: [], markers: fills.filter((m) => m.time <= (bars.at(-1)?.time ?? 0)) }],
  [picked, results, bars, fillKey]);                                               // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (state !== "ready" || !engine.current) return;
    const e = engine.current;
    e.drawn = draw(e.L, e.chart, e.candles, bars, layers, e.drawn);
  }, [state, bars, layers, engine]);
  useEffect(() => {                                                                // drawings belong to this chart's instrument
    if (state !== "ready" || !engine.current) return;
    engine.current.layer.setContext(drawKey, 86400);
    engine.current.layer.setBars(bars);
    if (!replay.on) engine.current.chart.timeScale().fitContent();
  }, [state, drawKey, bars, engine, replay.on]);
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
        <button type="button" className="btn small" onClick={() => setPanel(panel?.kind === "pick" ? null : { kind: "pick" })} aria-expanded={panel?.kind === "pick"}><Icon name="plus" size={14} /> Indicator</button>
        <button type="button" className="btn small" onClick={() => setPanel(panel?.kind === "script" ? null : { kind: "script" })} aria-expanded={panel?.kind === "script"}><Icon name="code" size={14} /> Scripts</button>
        <button type="button" className="btn small" onClick={() => setPanel(panel?.kind === "draw" ? null : { kind: "draw" })} aria-expanded={panel?.kind === "draw"}><Icon name="edit" size={14} /> Draw</button>
        <button type="button" className="btn small" onClick={() => setPanel(panel?.kind === "trade" ? null : { kind: "trade" })} aria-expanded={panel?.kind === "trade"}><Icon name="play" size={14} /> Replay &amp; trade</button>
        {alerts && where ? <button type="button" className="btn small" onClick={() => setPanel(panel?.kind === "alert" ? null : { kind: "alert" })} aria-expanded={panel?.kind === "alert"}><Icon name="bell" size={14} /> Alert</button> : null}
        {picked.map((inst) => (
          <span key={inst.id} className={`sm-chart-chip ${errorOf(inst.id) ? "bad" : ""}`} title={errorOf(inst.id)?.message || (INDICATORS[inst.type]?.description ?? "Your script")}>
            <button type="button" onClick={() => setEditing(editing === inst.id ? null : inst.id)}>{labelOf(inst, results)}</button>
            <button type="button" aria-label={`Remove ${labelOf(inst, results)}`} onClick={() => change(picked.filter((x) => x.id !== inst.id))}>×</button>
          </span>))}
        {layouts ? <LayoutMenu layouts={layouts} items={picked.map(({ id, type, params, script, inputs }) => ({ id, type, params, script, inputs }))}
          onApply={(items) => change(items.map(restore).filter(Boolean))} /> : null}
        {edited ? <ParamFields specs={edited.type === "script" ? results[edited.id]?.result?.inputs : INDICATORS[edited.type].params}
          values={edited.type === "script" ? edited.inputs : edited.params}
          onChange={(v) => change(picked.map((x) => (x.id === editing ? (x.type === "script" ? { ...x, inputs: v } : { ...x, params: v }) : x)))} /> : null}
      </div>
      {panel?.kind === "pick" ? <IndicatorPicker onClose={() => setPanel(null)} onPick={(type) => { change([...picked, instance({ id: newId(), type })]); setPanel(null); }} /> : null}
      {panel?.kind === "trade" ? <div className="sm-trade"><ReplayBar replay={replay} bars={all} />
        <PaperPanel account={account} symbol={drawKey} price={bars.at(-1)?.close} time={bars.at(-1)?.time} onChange={paperChanged} /></div> : null}
      {panel?.kind === "alert" ? <AlertPanel alerts={alerts} where={where} picked={picked} last={bars.at(-1)?.close} onClose={() => setPanel(null)} /> : null}
      {panel?.kind === "draw" ? <DrawToolbar layer={engine.current?.layer} /> : null}
      {panel?.kind === "script" ? <ScriptPanel library={library} community={community} error={panel.for ? errorOf(panel.for) : null} onRun={runOnChart} onClose={() => setPanel(null)} editorLoad={editorLoad} /> : null}
      {state !== "ready" && state !== "loading" ? <p className="sm-chart-msg">{state}</p> : null}
      {bars.length ? null : <p className="sm-chart-msg muted">No prices for this one yet.</p>}
      <div ref={box} className="sm-chart-box" style={{ height }} tabIndex={0} role="application" aria-label="Price chart" />
      {strategy ? <StrategyReport name={strategy.r.meta.name} report={strategy.r.strategy} dateOf={dateOf} /> : null}
    </div>
  );
}
