/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Under the grid: how many rows are shown, the totals of the money / number columns for them, Excel's status bar for the
// cells selected, whether everything is saved, and the cells that were not (click one to go to it).
import { display } from "./cells.js";

const n2 = (v) => display({ type: "number" }, Math.round(v * 100) / 100);

export function Footer({ shown, total, noun, sums, columns, range, marks, onGo, readOnly, waiting = 0 }) {
  const saving = marks.filter((m) => m.kind === "saving").length, bad = marks.filter((m) => m.kind !== "saving");
  const head = (k) => columns.find((c) => c.key === k)?.head || k;
  return (
    <div className="gx-grid-foot" aria-live="polite">
      <span><b>{shown.toLocaleString()}</b>{shown !== total ? ` of ${total.toLocaleString()}` : ""} {noun}</span>
      {Object.entries(sums).slice(0, 6).map(([k, v]) => <span key={k} className="muted">Σ {head(k)} <b>{display(columns.find((c) => c.key === k) || {}, v)}</b></span>)}
      {range && range.count > 1 ? <span className="gx-sel">Selected {range.count}{range.numbers ? ` · Sum ${n2(range.sum)} · Avg ${n2(range.avg)} · Min ${n2(range.min)} · Max ${n2(range.max)}` : ""}</span> : null}
      <span className={`gx-state${bad.length ? " bad" : ""}`}>{readOnly ? "View only" : saving ? `Saving ${saving}…` : bad.length ? `${bad.length} not saved` : waiting ? `${waiting} new not saved yet` : "All changes saved"}</span>
      {bad.length ? <div className="gx-marks">{bad.slice(0, 20).map((m) => (
        <button key={`${m.rowKey}|${m.key ?? ""}`} type="button" className={`gx-mark ${m.kind}`} onClick={() => onGo(m)}>
          {m.label || m.rowKey}{m.key ? ` · ${head(m.key)}` : ""}: {m.kind === "needs" ? `not added yet - ${m.text}` : m.text}</button>))}</div> : null}
    </div>
  );
}
