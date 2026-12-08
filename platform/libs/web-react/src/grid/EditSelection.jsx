/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// "Edit selection": the selected rows x columns of a grid opened in a panel as a small form - lists as dropdowns, dates
// and times with pickers. Set a whole column at once (the top line), change cells one by one, or paste a block copied
// from Excel into any cell (it fills right and down), then Put back: every change goes into the grid in one step (one
// undo) and is saved to its item like a typed cell. One row opens as a form (every field, label beside it): first what
// about(row) tells (its id and number - keys first), then every column in the grid's order, the read-only ones shown as
// text; the page's actions for one row (open it in full...) at the foot. Esc / Cancel leaves the grid as it was.
import { useEffect, useMemo, useState } from "react";
import { display, parseTime } from "./cells.js";
import { suggest } from "./times.js";
import { TimeList } from "./TimeList.jsx";
import { ONE_BY_ONE, cellId, changesOf, draftOf, isBlock, pasteInto, setColumn } from "./selection.js";
import { optLabel } from "./view.js";

const INPUT = { date: "date", number: "number", money: "number" };

/** A time typed the quick way - 930, 9.30, 9:30 pm - with the quarter hours offered as you type (24 hours shown). */
export function TimeInput({ value, onChange, label, placeholder = "", onPaste }) {
  const [open, setOpen] = useState(false), [at, setAt] = useState(0), [q, setQ] = useState(null);
  const text = q ?? (value || "");
  const list = suggest(q ?? "", value || "");
  const done = (t) => { onChange(t); setQ(null); setOpen(false); };
  const key = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setAt((i) => Math.min(list.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
    else if (e.key === "Enter" && open) { e.preventDefault(); const t = list[at] || parseTime(text); if (t) done(t); }
    else if (e.key === "Escape") { setQ(null); setOpen(false); }
  };
  return (
    <span className="gx-timein">
      <input aria-label={label} value={text} placeholder={placeholder || "e.g. 930"} inputMode="numeric" autoComplete="off" onPaste={onPaste}
        onFocus={() => setOpen(true)} onKeyDown={key} onChange={(e) => { setQ(e.target.value); setAt(0); setOpen(true); }}
        onBlur={() => { if (q !== null) { const t = parseTime(q); onChange(t || q); setQ(null); } setOpen(false); }} />
      {open && list.length ? <TimeList q={q ?? ""} around={value || ""} at={at} onPick={done} onHover={setAt} /> : null}
    </span>);
}

/** One input for a column's value (the value as stored: a list's value, a date as YYYY-MM-DD). */
export function ValueInput({ col, value, onChange, label, placeholder = "", onPasteBlock }) {
  const v = value ?? "";
  const paste = onPasteBlock ? (e) => { const t = e.clipboardData?.getData("text/plain"); if (isBlock(t)) { e.preventDefault(); onPasteBlock(t); } } : undefined;
  if (col.type === "select") {
    return (
      <select aria-label={label} value={String(v)} onPaste={paste} onChange={(e) => onChange(e.target.value)}>
        <option value="">{placeholder || "-"}</option>
        {(col.options || []).map((o) => <option key={String(o?.value ?? o)} value={String(o?.value ?? o)}>{optLabel(o)}</option>)}
      </select>);
  }
  if (col.type === "time") return <TimeInput value={v} label={label} placeholder={placeholder} onChange={onChange} onPaste={paste} />;
  if (col.type === "long") return <textarea aria-label={label} rows={1} value={v} placeholder={placeholder} onPaste={paste} onChange={(e) => onChange(e.target.value)} />;
  return <input aria-label={label} onPaste={paste} type={INPUT[col.type] || "text"} step={col.type === "money" ? "0.01" : undefined} value={v} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;
}

function SetAll({ col, onSet }) {
  const [v, setV] = useState("");
  return (
    <div className="gx-edit-all">
      <ValueInput col={col} value={v} onChange={setV} label={`Set every ${col.head}`} placeholder="Set all…" />
      <button type="button" className="btn small" onClick={() => onSet(v)} title={`Give every selected row this ${col.head}`}>All</button>
    </div>);
}

/** about(row) -> [{label, value, key?}] or a Promise of it: null while it comes, [] when there is nothing (or it failed). */
function useFacts(about, row) {
  const [facts, setFacts] = useState(null);
  useEffect(() => {
    if (!about || !row) return undefined;
    let gone = false;
    Promise.resolve().then(() => about(row)).then((f) => { if (!gone) setFacts(Array.isArray(f) ? f : []); }, () => { if (!gone) setFacts([]); });
    return () => { gone = true; };
  }, [about, row]);
  return facts;
}

const shownValue = (v) => (v === "" || v === null || v === undefined ? "-" : typeof v === "object" ? JSON.stringify(v) : String(v));

/** What a row is, before its fields: keys (id, number) first and marked, then the rest - read only. */
function Facts({ facts }) {
  if (facts === null) return <p className="gx-edit-facts muted">Loading the details…</p>;
  if (!facts.length) return null;
  const ordered = [...facts.filter((f) => f.key), ...facts.filter((f) => !f.key)];
  return (
    <dl className="gx-edit-facts" aria-label="Details">{ordered.map((f) => (
      <div key={f.label} className={f.key ? "key" : ""}><dt>{f.label}</dt><dd>{shownValue(f.value)}</dd></div>))}
    </dl>);
}

/** Props: items (rows), cols, get(row, col), label(row) (what names a row: job no., date), skipped {rows, cols}, onApply(changes) -> n, onClose.
 * One row: all (every column shown, read-only ones as text), about(row) (facts first), actions [{label, run, off, danger}] at the foot. */
export function EditSelection({ items, cols, all = null, about = null, actions = [], get, label, skipped = {}, noun = "rows", onApply, onClose }) {
  const start = useMemo(() => draftOf(items, cols, get), [items, cols, get]);
  const [draft, setDraft] = useState(start), [errors, setErrors] = useState([]);
  const one = items.length <= ONE_BY_ONE;
  const { changes } = changesOf(items, cols, draft, get);
  useEffect(() => { const esc = (e) => { if (e.key === "Escape") onClose(); }; document.addEventListener("keydown", esc); return () => document.removeEventListener("keydown", esc); }, [onClose]);
  const put = () => {
    const out = changesOf(items, cols, draft, get);
    if (out.errors.length) return setErrors(out.errors);
    onApply(out.changes);
    onClose();
  };
  const bad = new Set(errors.map((e) => `${e.i}|${e.key}`));
  const cls = (i, c) => (bad.has(cellId(i, c)) ? "bad" : String(draft[cellId(i, c)] ?? "") !== String(start[cellId(i, c)] ?? "") ? "changed" : "");
  const field = (i, c, j) => (
    <ValueInput col={c} value={draft[cellId(i, c)]} label={items.length === 1 ? c.head : `${c.head}, ${label(items[i])}`}
      onChange={(v) => setDraft((d) => ({ ...d, [cellId(i, c)]: v }))} onPasteBlock={(t) => setDraft((d) => pasteInto(d, items, cols, i, j, t))} />);
  const single = items.length === 1;
  const facts = useFacts(single ? about : null, items[0]);
  const formCols = single && all ? all : cols;
  return (
    <div className="gx-modal" role="dialog" aria-modal="true" aria-label="Edit selection" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="gx-modal-box">
        <header className="gx-modal-head">
          <h2>{single ? `Edit ${label(items[0])}` : `Edit ${items.length} ${noun} × ${cols.length} column${cols.length === 1 ? "" : "s"}`}</h2>
          {!(single && all) && (skipped.rows || skipped.cols) ? <small className="muted">Left out (cannot be changed here): {skipped.rows ? `${skipped.rows} rows` : ""}{skipped.rows && skipped.cols ? ", " : ""}{skipped.cols ? `${skipped.cols} columns` : ""}</small> : null}
        </header>
        {single ? (
          <div className="gx-edit-one">
            {about ? <Facts facts={facts} /> : null}
            <div className="gx-edit-form">{formCols.map((c) => {
              const j = cols.indexOf(c);
              return j < 0
                ? <label key={c.key} className="ro"><span>{c.head}</span><output aria-label={c.head}>{shownValue(display(c, get(items[0], c)))}</output></label>
                : <label key={c.key} className={cls(0, c)}><span>{c.head}</span>{field(0, c, j)}</label>;
            })}
            </div>
          </div>) : (
        <div className="gx-edit-scroll">
          <table className="gx-edit">
            <thead>
              <tr><th />{cols.map((c) => <th key={c.key}>{c.head}</th>)}</tr>
              <tr className="gx-edit-allrow"><th>All rows</th>{cols.map((c) => <td key={c.key}><SetAll col={c} onSet={(v) => setDraft((d) => setColumn(d, items, c, v))} /></td>)}</tr>
            </thead>
            {one ? (
              <tbody>{items.map((row, i) => (
                <tr key={i}><th title={label(row)}>{label(row)}</th>{cols.map((c, j) => <td key={c.key} className={cls(i, c)}>{field(i, c, j)}</td>)}</tr>))}
              </tbody>) : (
              <tbody><tr><td colSpan={cols.length + 1} className="muted">{items.length} rows: set a whole column above (one by one up to {ONE_BY_ONE} rows).</td></tr></tbody>)}
          </table>
        </div>)}
        {errors.length ? <p className="gx-edit-errors">{errors.slice(0, 5).map((e) => `${label(items[e.i])}: ${e.why}`).join(" · ")}</p> : null}
        <footer className="gx-modal-foot">
          <small className="muted">{changes.length ? `${changes.length} change${changes.length === 1 ? "" : "s"} - each saved to its ${noun.replace(/s$/, "")}; one Undo takes them all back.` : single ? "Change any field, then Put back." : "Tip: paste a block copied from Excel into a cell - it fills right and down."}</small>
          <span className="gx-grow" />
          {actions.map((a) => (
            <button key={a.label} type="button" className={`btn ${a.danger ? "danger" : ""}`} disabled={!!a.off} title={a.off || a.title || ""} onClick={() => { onClose(); a.run(); }}>{a.label}</button>))}
          <button type="button" className="btn" onClick={onClose}>{cols.length ? "Cancel" : "Close"}</button>
          {cols.length ? <button type="button" className="btn primary" disabled={!changes.length} onClick={put}>Put back</button> : null}
        </footer>
      </div>
    </div>);
}

/** What names a row in the panel: the first 2 shown columns' values (date, job no.), as the grid shows them. */
export const labeller = (shown, get) => (row) => shown.filter((c) => !c.own).slice(0, 2).map((c) => display(c, get(row, c))).filter(Boolean).join(" · ") || "Row";
