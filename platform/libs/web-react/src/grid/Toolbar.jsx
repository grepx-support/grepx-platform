/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Above the grid: search every column, the filters on (a chip each - click x to drop it), sorted by, undo / redo, the
// columns menu (show / hide, how many frozen, compact rows), Add column, Edit selection (the selected cells in a panel),
// Group by, Views (saved ways of looking) and the page's own buttons.
import { useState } from "react";
import { Popover } from "./Popover.jsx";
import { Views } from "./Views.jsx";
import { filterText } from "./view.js";

function Columns({ all, hidden, freeze, dense, onHidden, onFreeze, onDense, onReset }) {
  const [at, setAt] = useState(null);
  return (
    <>
      <button type="button" className="btn small" onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); setAt({ x: b.left, y: b.bottom + 4 }); }}>Columns</button>
      {at ? <Popover at={at} onClose={() => setAt(null)} label="Columns">
        <ul className="gx-values">{all.map((c) => (
          <li key={c.key}><label><input type="checkbox" checked={!hidden.includes(c.key)} onChange={() => onHidden(hidden.includes(c.key) ? hidden.filter((k) => k !== c.key) : [...hidden, c.key])} /> {c.head}</label></li>))}</ul>
        <label className="gx-pop-row"><input type="checkbox" checked={!!dense} onChange={(e) => onDense(e.target.checked)} /> Compact rows (more on screen)</label>
        <label>Frozen on the left <select value={freeze} onChange={(e) => onFreeze(Number(e.target.value))}>{[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        <button type="button" className="link" onClick={onReset}>Reset layout</button>
      </Popover> : null}
    </>
  );
}

export function Toolbar({ label, search, onSearch, filters, sort, all, onFilter, onSort, canUndo, canRedo, onUndo, onRedo, prefs, onPrefs, onAddColumn, onEditSelection, selected = "",
  groupable = [], groupBy = "", onGroup, views = null, actions = [], onAddRow = null }) {
  const col = (k) => all.find((c) => c.key === k);
  return (
    <div className="gx-grid-bar">
      <input type="search" className="gx-search" placeholder={`Search ${label}…`} value={search} onChange={(e) => onSearch(e.target.value)} aria-label={`Search ${label}`} />
      {Object.entries(filters).filter(([k]) => col(k)).map(([k, f]) => (
        <span key={k} className="chip on">{filterText(col(k), f)}<button type="button" aria-label="Remove filter" onClick={() => onFilter(k, null)}>×</button></span>))}
      {sort && col(sort.key) ? <span className="chip">Sorted by {col(sort.key).head} {sort.desc ? "↓" : "↑"}<button type="button" aria-label="Remove sort" onClick={() => onSort(null)}>×</button></span> : null}
      <span className="gx-grow" />
      {actions.map((a) => <button key={a.label} type="button" className="btn small" title={a.title || ""} onClick={a.run}>{a.label}</button>)}
      {views ? <Views {...views} /> : null}
      {groupable.length ? (
        <label className="gx-group">Group
          <select value={groupBy} onChange={(e) => onGroup(e.target.value)} aria-label="Group rows by">
            <option value="">None</option>{groupable.map((c) => <option key={c.key} value={c.key}>{c.head}</option>)}
          </select></label>) : null}
      <button type="button" className="btn small primary" disabled={!onEditSelection} onClick={onEditSelection}
        title="Change many cells together (Ctrl+E): select cells, whole rows (row numbers, Shift / Ctrl for more) or columns. One cell selected, or a row number double-clicked: that whole row">
        {selected === "row" ? "Edit row" : `Edit selection${onEditSelection && selected ? ` (${selected})` : ""}`}</button>
      <button type="button" className="btn small" disabled={!canUndo} onClick={onUndo} title="Undo (Ctrl+Z)">Undo</button>
      <button type="button" className="btn small" disabled={!canRedo} onClick={onRedo} title="Redo (Ctrl+Y)">Redo</button>
      <Columns all={all} hidden={prefs.hidden} freeze={prefs.freeze} dense={prefs.dense} onHidden={(hidden) => onPrefs({ hidden })} onFreeze={(freeze) => onPrefs({ freeze })} onDense={(dense) => onPrefs({ dense })}
        onReset={() => onPrefs({ widths: {}, order: [], hidden: [], freeze: 1 })} />
      {onAddRow ? <button type="button" className="btn small" onClick={onAddRow} title="A new row at the bottom (right-click a row: Duplicate)">+ Row</button> : null}
      {onAddColumn ? <button type="button" className="btn small" onClick={onAddColumn}>+ Column</button> : null}
    </div>
  );
}
