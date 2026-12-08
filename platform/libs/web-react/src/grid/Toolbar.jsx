/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Above the grid: search every column, the filters on (a chip each - click x to drop it), sorted by, undo / redo, the
// columns menu (show / hide, how many frozen), Add column, and Edit selection (the selected cells in a panel).
import { useState } from "react";
import { Popover } from "./Popover.jsx";
import { filterText } from "./view.js";

function Columns({ all, hidden, freeze, onHidden, onFreeze, onReset }) {
  const [at, setAt] = useState(null);
  return (
    <>
      <button type="button" className="btn small" onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); setAt({ x: b.left, y: b.bottom + 4 }); }}>Columns</button>
      {at ? <Popover at={at} onClose={() => setAt(null)} label="Columns">
        <ul className="gx-values">{all.map((c) => (
          <li key={c.key}><label><input type="checkbox" checked={!hidden.includes(c.key)} onChange={() => onHidden(hidden.includes(c.key) ? hidden.filter((k) => k !== c.key) : [...hidden, c.key])} /> {c.head}</label></li>))}</ul>
        <label>Frozen on the left <select value={freeze} onChange={(e) => onFreeze(Number(e.target.value))}>{[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        <button type="button" className="link" onClick={onReset}>Reset layout</button>
      </Popover> : null}
    </>
  );
}

export function Toolbar({ label, search, onSearch, filters, sort, all, onFilter, onSort, canUndo, canRedo, onUndo, onRedo, prefs, onPrefs, onAddColumn, onEditSelection, selected = "" }) {
  const col = (k) => all.find((c) => c.key === k);
  return (
    <div className="gx-grid-bar">
      <input type="search" className="gx-search" placeholder={`Search ${label}…`} value={search} onChange={(e) => onSearch(e.target.value)} aria-label={`Search ${label}`} />
      {Object.entries(filters).filter(([k]) => col(k)).map(([k, f]) => (
        <span key={k} className="chip on">{filterText(col(k), f)}<button type="button" aria-label="Remove filter" onClick={() => onFilter(k, null)}>×</button></span>))}
      {sort && col(sort.key) ? <span className="chip">Sorted by {col(sort.key).head} {sort.desc ? "↓" : "↑"}<button type="button" aria-label="Remove sort" onClick={() => onSort(null)}>×</button></span> : null}
      <span className="gx-grow" />
      <button type="button" className="btn small primary" disabled={!onEditSelection} onClick={onEditSelection}
        title="Select cells, whole rows (row numbers) or columns - Ctrl adds more - then change them together">Edit selection{onEditSelection && selected ? ` (${selected})` : ""}</button>
      <button type="button" className="btn small" disabled={!canUndo} onClick={onUndo} title="Undo (Ctrl+Z)">Undo</button>
      <button type="button" className="btn small" disabled={!canRedo} onClick={onRedo} title="Redo (Ctrl+Y)">Redo</button>
      <Columns all={all} hidden={prefs.hidden} freeze={prefs.freeze} onHidden={(hidden) => onPrefs({ hidden })} onFreeze={(freeze) => onPrefs({ freeze })}
        onReset={() => onPrefs({ widths: {}, order: [], hidden: [], freeze: 1 })} />
      {onAddColumn ? <button type="button" className="btn small" onClick={onAddColumn}>+ Column</button> : null}
    </div>
  );
}
