/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Alerts from the chart: on this instrument's price, one of the chart's indicators, or one of its scripts' signals.
// Checked on the servers after new prices (the analytics service); a hit shows in Alerts and goes to the webhook given.
// `alerts` is the product's port ({list, save, remove}); `where` = {asset_class, instrument}.
import { useEffect, useState } from "react";
import { INDICATORS } from "../ta/indicators.js";
import { OPS } from "../alerts/evaluate.js";

export function AlertPanel({ alerts, where, picked, last, onClose }) {
  const [list, setList] = useState([]), [note, setNote] = useState("");
  const [form, setForm] = useState({ source: "price", op: "crosses_above", value: last ? Number(last.toFixed(4)) : 0, notify_url: "" });
  const refresh = () => alerts.list().then((l) => setList(l.filter((a) => a.instrument === where.instrument))).catch(() => setList([]));
  useEffect(() => { refresh(); }, [alerts, where.instrument]);                      // eslint-disable-line react-hooks/exhaustive-deps
  const sources = [{ id: "price", label: "Price" }, ...picked.map((x) => ({ id: x.id, label: x.type === "script" ? `Script: ${x.script.name}` : INDICATORS[x.type]?.name }))];
  const chosen = picked.find((x) => x.id === form.source);
  const save = async () => {
    const base = { ...where, notify_url: form.notify_url };
    const body = !chosen ? { ...base, kind: "price", op: form.op, value: Number(form.value), name: `${where.instrument} price ${OPS[form.op]} ${form.value}` }
      : chosen.type === "script" ? { ...base, kind: "script", script: chosen.script, inputs: chosen.inputs || {}, name: `${where.instrument} · ${chosen.script.name}` }
        : { ...base, kind: "indicator", indicator: { type: chosen.type, params: chosen.params }, op: form.op, value: Number(form.value), name: `${where.instrument} ${INDICATORS[chosen.type].short} ${OPS[form.op]} ${form.value}` };
    try { await alerts.save(body); setNote("Alert on - checked after new prices"); refresh(); } catch (err) { setNote(err?.message || "Not saved"); }
  };
  const level = !chosen || chosen.type !== "script";
  return (
    <section className="sm-alerts" aria-label="Alerts">
      <div className="row">
        <label>When<select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>{sources.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        {level ? <><select aria-label="Condition" value={form.op} onChange={(e) => setForm({ ...form, op: e.target.value })}>{Object.entries(OPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <input type="number" aria-label="Level" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></> : <span className="small muted">gives a signal on the latest bar</span>}
        <input aria-label="Webhook (optional)" placeholder="Slack / Teams / Discord webhook (optional)" value={form.notify_url} onChange={(e) => setForm({ ...form, notify_url: e.target.value })} />
        <button type="button" className="btn small primary" onClick={save}>Create alert</button>
        <button type="button" className="btn small" onClick={onClose}>Close</button><span className="small muted">{note}</span>
      </div>
      {list.length ? <ul>{list.map((a) => <li key={a.id}>{a.name}<button type="button" className="btn small" onClick={() => alerts.remove(a.id).then(refresh)}>Remove</button></li>)}</ul>
        : <p className="small muted">No alerts on this one yet.</p>}
    </section>
  );
}
