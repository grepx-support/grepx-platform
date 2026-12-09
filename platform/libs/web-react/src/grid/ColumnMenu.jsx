/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A column's menu (the arrow on its heading): sort, filter - tick the values to keep (with search) or a from / to range
// for numbers, money and dates - hide it, freeze up to it, and for the person's own columns edit or remove.
import { useMemo, useState } from "react";
import { Popover } from "./Popover.jsx";
import { distinct } from "./view.js";

const RANGED = new Set(["number", "money", "date", "time"]);

function Values({ col, rows, get, filter, onApply }) {
  const all = useMemo(() => distinct(rows, col, get), [rows, col, get]);
  const [q, setQ] = useState("");
  const [on, setOn] = useState(() => new Set(filter?.values || all.map((v) => v.label)));
  const shown = all.filter((v) => !q || v.label.toLowerCase().includes(q.toLowerCase()));
  const flip = (l) => { const n = new Set(on); if (n.has(l)) n.delete(l); else n.add(l); setOn(n); };
  return (
    <>
      <input type="search" placeholder="Search values" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search values" />
      <div className="gx-pop-row"><button type="button" className="link" onClick={() => setOn(new Set(all.map((v) => v.label)))}>All</button>
        <button type="button" className="link" onClick={() => setOn(new Set())}>None</button></div>
      <ul className="gx-values">{shown.map((v) => (
        <li key={v.label}><label><input type="checkbox" checked={on.has(v.label)} onChange={() => flip(v.label)} /> {v.label || "(blank)"} <small className="muted">{v.count}</small></label></li>))}</ul>
      <button type="button" className="btn primary small" onClick={() => onApply(on.size === all.length ? null : { values: [...on] })}>Apply</button>
    </>
  );
}

function Range({ col, filter, onApply }) {
  const [min, setMin] = useState(filter?.min ?? ""), [max, setMax] = useState(filter?.max ?? "");
  const type = col.type === "date" ? "date" : col.type === "time" ? "time" : "number";
  return (
    <>
      <div className="gx-pop-row"><label>From <input type={type} value={min} onChange={(e) => setMin(e.target.value)} /></label>
        <label>To <input type={type} value={max} onChange={(e) => setMax(e.target.value)} /></label></div>
      <button type="button" className="btn primary small" onClick={() => onApply(min === "" && max === "" ? null : { min, max })}>Apply</button>
    </>
  );
}

export function ColumnMenu({ col, at, rows, get, sort, filter, onSort, onFilter, onHide, onFreeze, onEditOwn, onRemoveOwn, onClose }) {
  const ranged = RANGED.has(col.type) || col.numeric;
  return (
    <Popover at={at} onClose={onClose} label={`${col.head} column`}>
      <b className="gx-pop-title">{col.head}</b>
      <div className="gx-pop-row">
        <button type="button" className={`btn small${sort?.key === col.key && !sort.desc ? " on" : ""}`} onClick={() => onSort({ key: col.key, desc: false })}>Sort {ranged ? "low → high" : "A → Z"}</button>
        <button type="button" className={`btn small${sort?.key === col.key && sort.desc ? " on" : ""}`} onClick={() => onSort({ key: col.key, desc: true })}>{ranged ? "High → low" : "Z → A"}</button>
      </div>
      <div className="gx-pop-sec">Filter
        {ranged ? <Range col={col} filter={filter} onApply={onFilter} /> : <Values col={col} rows={rows} get={get} filter={filter} onApply={onFilter} />}
        <button type="button" className="link" onClick={() => onFilter({ blank: true })}>Only blanks</button>
        {filter ? <button type="button" className="link" onClick={() => onFilter(null)}>Clear filter</button> : null}
      </div>
      <div className="gx-pop-row">
        <button type="button" className="btn small" onClick={onHide}>Hide column</button>
        <button type="button" className="btn small" onClick={onFreeze}>Freeze up to here</button>
      </div>
      {col.own ? <div className="gx-pop-row"><button type="button" className="btn small" onClick={onEditOwn}>Edit</button>
        <button type="button" className="btn small danger" onClick={onRemoveOwn}>Remove column</button></div> : null}
    </Popover>
  );
}
