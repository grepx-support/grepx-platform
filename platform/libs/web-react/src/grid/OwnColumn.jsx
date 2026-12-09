/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Add (or edit) one of the person's own columns: a formula over the row's columns by heading (click a heading to put it
// in) - checked as typed against the first rows - or a notes column. Kept on this browser, never sent.
import { useMemo, useState } from "react";
import { Popover } from "./Popover.jsx";
import { evaluator } from "./formula.js";
import { display } from "./cells.js";

const EXAMPLES = ["=[A]+[B]", "=IF([A]>100,\"High\",\"Low\")", "=ROUND([A]/[B]*100,1)"];

export function OwnColumn({ at, columns, rows, Parser, start, onSave, onClose }) {
  const [name, setName] = useState(start?.head || "");
  const [kind, setKind] = useState(start ? (start.formula ? "formula" : "notes") : "formula");
  const [formula, setFormula] = useState(start?.formula || "=");
  const base = columns.filter((c) => !c.own);
  const check = useMemo(() => {
    if (kind !== "formula" || !Parser) return null;
    try { const f = evaluator(formula, base, Parser); return { ok: rows.filter((r) => !r.draft).slice(0, 3).map(f) }; } catch (err) { return { error: err.message }; }
  }, [kind, formula, base, rows, Parser]);
  const ready = name.trim() && (kind === "notes" || (check && !check.error));
  return (
    <Popover at={at} onClose={onClose} label="Own column" width={380}>
      <b className="gx-pop-title">{start ? "Edit column" : "Add a column"}</b>
      <label>Name <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Margin" autoFocus /></label>
      <div className="gx-pop-row" role="radiogroup">
        <label><input type="radio" checked={kind === "formula"} onChange={() => setKind("formula")} /> Formula</label>
        <label><input type="radio" checked={kind === "notes"} onChange={() => setKind("notes")} /> Notes</label>
      </div>
      {kind === "formula" ? <>
        <textarea rows={2} value={formula} onChange={(e) => setFormula(e.target.value)} aria-label="Formula" spellCheck={false} />
        <div className="gx-heads">{base.map((c) => <button key={c.key} type="button" className="chip" onClick={() => setFormula((f) => `${f}[${c.head}]`)}>{c.head}</button>)}</div>
        <small className="muted">Excel functions work: SUM, IF, ROUND, TEXT, DATEDIF… e.g. {EXAMPLES.join("  ")}</small>
        {check?.error ? <p className="k-error">{check.error}</p> : check ? <small>First rows: {check.ok.map((v) => display({ type: typeof v === "number" ? "number" : "text" }, v)).join(" · ") || "-"}</small> : null}
      </> : <small className="muted">Free text for each row, kept on this browser.</small>}
      <button type="button" className="btn primary small" disabled={!ready}
        onClick={() => onSave({ key: start?.key || `own-${Date.now().toString(36)}`, head: name.trim(), own: true, ...(kind === "formula" ? { formula } : {}) })}>{start ? "Save" : "Add column"}</button>
    </Popover>
  );
}
