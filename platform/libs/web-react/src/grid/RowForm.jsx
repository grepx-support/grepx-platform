/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// One row of a grid opened as a form (double-click its row number or a grey cell, Ctrl+E): a header that says what it
// is (title, a state pill, one line under it, its id to copy), then two columns - the fields to change on the left,
// label above each, and on the right what is still missing in a banner and the details that cannot be changed here,
// highlighted (about(row) facts and the read-only columns). The form never moves while it fills in: the box has a fixed
// size, the fields are drawn at once and stay where they are, and what about(row) brings arrives in the right column
// (grey lines hold its place meanwhile) and in the id line, kept free for it - nothing is pushed down under the
// pointer. On a narrow screen the details go under the fields. Both follow the groups' order (col.group, fact.group,
// heading(row).order); col.inForm === false leaves a column out (shown in the header instead); col.formHead: its label
// here when the grid's own heading is a short sheet heading. Facts with more: true go last, under the fields ("Other
// fields") - everything else the row has, so the form holds every field; about(row) adds read-only lines to a
// section ({label, value, group}), the id ({key: true}) and what is missing ({role: "alert"}). Read-only values are
// plain text, never an empty-looking box. Save puts every change back in one step (one undo); Esc / Cancel leaves it.
import { useEffect, useMemo, useState } from "react";
import { display } from "./cells.js";
import { ValueInput } from "./EditSelection.jsx";
import { cellId, changesOf, draftOf, pasteInto } from "./selection.js";

const HINT = { select: "Choose…", time: "e.g. 930", money: "0.00" };   // what an empty field says, so it reads as a field
const WAIT = [1, 2, 3, 4, 5, 6];                                     // grey lines where the details will be, while they come
const text = (v) => (v === "" || v === null || v === undefined ? "" : String(v));

/** about(row) -> facts, or a Promise of them: null while they come, [] when there are none (or it failed). */
function useFacts(about, row) {
  const [facts, setFacts] = useState(about ? null : []);
  useEffect(() => {
    if (!about) return undefined;
    let gone = false;
    Promise.resolve().then(() => about(row)).then((f) => { if (!gone) setFacts(Array.isArray(f) ? f : []); }, () => { if (!gone) setFacts([]); });
    return () => { gone = true; };
  }, [about, row]);
  return facts;
}

/** The groups in order (heading's order first, then as the columns and facts name them), each with its columns and facts. */
export function sectionsOf(all, facts, order = []) {
  const ordered = [], by = new Map();
  const at = (name) => { const k = name || "Details"; if (!by.has(k)) { by.set(k, { title: k, cols: [], facts: [] }); ordered.push(k); } return by.get(k); };
  all.filter((c) => c.inForm !== false).forEach((c) => at(c.group).cols.push(c));
  (facts || []).filter((f) => !f.key && !f.role && !f.more && text(f.value)).forEach((f) => at(f.group).facts.push(f));
  const rank = (k) => (order.includes(k) ? order.indexOf(k) : order.length + ordered.indexOf(k));
  return [...ordered].sort((a, b) => rank(a) - rank(b)).map((k) => by.get(k)).filter((s) => s.cols.length || s.facts.length);
}

function Copy({ value }) {
  const [done, setDone] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* the browser said no */ } };
  return <button type="button" className="gx-form-copy" onClick={copy} aria-label={`Copy ${value}`}>{done ? "Copied" : "Copy"}</button>;
}

/** Props: row, cols (the editable ones), all (every column, in the grid's order), get, heading(row) -> {title, subtitle, status: {label, color}},
 * about(row), label(row), noun, actions [{label, run, off, danger}], onApply(changes), onClose. */
export function RowForm({ row, cols, all, get, heading, about, label, noun = "rows", actions = [], onApply, onClose }) {
  const items = useMemo(() => [row], [row]);
  const start = useMemo(() => draftOf(items, cols, get), [items, cols, get]);
  const [draft, setDraft] = useState(start), [errors, setErrors] = useState([]);
  const facts = useFacts(about, row);
  const head = heading ? heading(row) : { title: label(row) };
  const { changes } = changesOf(items, cols, draft, get);
  useEffect(() => { const esc = (e) => { if (e.key === "Escape") onClose(); }; document.addEventListener("keydown", esc); return () => document.removeEventListener("keydown", esc); }, [onClose]);
  const save = () => {
    const out = changesOf(items, cols, draft, get);
    if (out.errors.length) return setErrors(out.errors);
    if (out.changes.length) onApply(out.changes);
    onClose();
  };
  const why = Object.fromEntries(errors.map((e) => [e.key, e.why]));
  const keys = (facts || []).filter((f) => f.key && text(f.value)), alerts = (facts || []).filter((f) => f.role === "alert" && text(f.value));
  const one = noun.replace(/s$/, "");
  const groups = sectionsOf(all, facts, head.order);
  const details = groups.flatMap((g) => [...g.cols.filter((c) => !cols.includes(c)).map((c) => ({ label: c.formHead || c.head, value: text(display(c, get(row, c))) }))
    .filter((d) => d.value), ...g.facts.map((f) => ({ label: f.label, value: text(f.value), wide: text(f.value).length > 60 }))]);
  const editables = groups.flatMap((g) => g.cols.filter((c) => cols.includes(c)));
  const more = (facts || []).filter((f) => f.more && text(f.value));
  const fields = [...editables.filter((c) => c.type !== "long"), ...editables.filter((c) => c.type === "long")];   // long text last, two columns wide: no gaps
  const line = (c) => {
    const j = cols.indexOf(c), changed = text(draft[cellId(0, c)]) !== text(start[cellId(0, c)]);
    return (
      <label key={c.key} className={`gx-form-field ${c.type === "long" ? "wide" : ""} ${changed ? "changed" : ""} ${why[c.key] ? "bad" : ""}`}>
        <span className="gx-form-label">{c.formHead || c.head}</span>
        <ValueInput col={c} value={draft[cellId(0, c)]} label={c.formHead || c.head} placeholder={HINT[c.type] || ""}
          onChange={(v) => setDraft((d) => ({ ...d, [cellId(0, c)]: v }))} onPasteBlock={(t) => setDraft((d) => pasteInto(d, items, cols, 0, j, t))} />
        {why[c.key] ? <small className="gx-form-why">{why[c.key]}</small> : null}
      </label>);
  };
  return (
    <div className="gx-modal" role="dialog" aria-modal="true" aria-labelledby="gx-form-title" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="gx-modal-box gx-form">
        <header className="gx-form-head">
          <div className="gx-form-titles">
            <h2 id="gx-form-title">{head.title || label(row)}{head.status ? <span className="gx-form-pill" style={{ "--c": head.status.color || "var(--muted)" }}>{head.status.label}</span> : null}</h2>
            {head.subtitle ? <p className="gx-form-sub">{head.subtitle}</p> : null}
            {about ? (                                             // the id's line is kept free while it comes: the header never grows
              <div className="gx-form-keys">{facts === null ? <span className="gx-form-wait gx-form-wait-key" aria-hidden="true" />
                : keys.map((k) => <p key={k.label} className="gx-form-key"><span>{k.label}</span><code>{k.value}</code><Copy value={String(k.value)} /></p>)}</div>)
              : null}
          </div>
          <button type="button" className="gx-form-close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className={`gx-form-body ${fields.length ? "" : "no-fields"}`}>
          {fields.length ? (
            <section className="gx-form-fields" aria-label={`Change this ${one}`}>{fields.map(line)}</section>) : null}
          <div className="gx-form-aside" aria-busy={facts === null}>
            {alerts.map((a) => <p key={a.label} className="gx-form-alert" role="note"><b>{a.label}:</b> {a.value}</p>)}
            {details.length || facts === null ? (
              <section className="gx-form-details" aria-label="Details">
                {details.map((d, i) => <div key={`${d.label}-${i}`} className={d.wide ? "wide" : ""}><span>{d.label}</span><b>{d.value}</b></div>)}
                {facts === null ? <>
                  {WAIT.map((n) => <div key={n} className="gx-form-wait-item" aria-hidden="true"><span className="gx-form-wait" /><span className="gx-form-wait wide" /></div>)}
                  <p className="gx-form-loading" role="status">Loading the details…</p></> : null}
              </section>) : null}
            {more.length ? (
              <section className="gx-form-more" aria-label="Other fields">
                <h3>Other fields</h3>
                <div>{more.map((d, i) => <div key={`${d.label}-${i}`} className={text(d.value).length > 60 || text(d.value).includes("\n") ? "wide" : ""}><span>{d.label}</span><b>{d.value}</b></div>)}</div>
              </section>) : null}
          </div>
        </div>
        <footer className="gx-form-foot">
          {actions.map((a) => (
            <button key={a.label} type="button" className={`btn ${a.danger ? "danger" : "gx-form-link"}`} disabled={!!a.off} title={a.off || a.title || ""} onClick={() => { onClose(); a.run(); }}>{a.label}</button>))}
          <span className="gx-grow" />
          {changes.length ? <small className="gx-form-count">{changes.length} change{changes.length === 1 ? "" : "s"}</small> : null}
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          {cols.length ? <button type="button" className="btn primary" disabled={!changes.length} onClick={save}>Save</button> : null}
        </footer>
      </div>
    </div>);
}
