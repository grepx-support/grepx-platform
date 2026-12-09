/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Rows picked in a grid (click the row numbers - Shift / Ctrl for more - or drag down any column) and what can be done
// to them all at once: Edit (one panel, a column set for all) and the page's own actions (rowActions: download, cancel...).
// Shown while two or more rows, or whole rows, are picked - floating over the grid's foot, so nothing on the page moves.
export function SelectionBar({ count, noun = "rows", actions = [], onEdit, onClear }) {
  if (!count) return null;
  const one = noun.replace(/s$/, "");
  return (
    <div className="gx-sel-bar" role="toolbar" aria-label={`${count} ${count === 1 ? one : noun} selected`}>
      <span><b>{count}</b> {count === 1 ? one : noun} selected</span>
      {onEdit ? <button type="button" className="btn small" onClick={onEdit} title="Ctrl+E">Edit {count === 1 ? one : `${count} ${noun}`}…</button> : null}
      {actions.map((a) => (
        <button key={a.label} type="button" className={`btn small ${a.danger ? "danger" : ""}`} disabled={!!a.off} title={a.off || a.title || ""} onClick={a.run}>{a.label}</button>))}
      <span className="gx-grow" />
      <button type="button" className="btn small" onClick={onClear} aria-label="Clear the selection" title="Clear the selection">✕</button>
    </div>);
}
