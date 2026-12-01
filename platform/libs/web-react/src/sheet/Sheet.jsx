/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Sheet: a list worked like Excel, inside the app - every product's lists can be shown this way (one look, one set of
// keys). Arrows / Tab / Enter move; typing or F2 edits; Enter or Tab saves; Esc cancels; Delete clears; Ctrl+C copies the
// selection (Shift+arrows widen it); Ctrl+V pastes a block from Excel - over the rows shown and, past the last row, as
// new rows. The last row is blank: typing there adds a row. Each cell is saved as it is left, through the page's own
// onSave (the service checks it); a cell that could not be saved stays marked with why.
//   <Sheet columns={[{ key, head, type: text|long|number|money|date|time|select, options, free, readOnly, width }]}
//     rows={list} rowKey={(r) => r.id} onSave={(row, key, value) => promise} onAdd={(values) => promise} label="Jobs" />
import { useRef, useState } from "react";
import { coerce, move, parseTSV, pastePlan, show, toTSV } from "./grid.js";

function Editor({ col, value, onDone }) {
  const [v, setV] = useState(value);
  const keys = (e) => {
    if (e.key === "Escape") { e.preventDefault(); onDone(null); }
    else if (e.key === "Enter" && !(col.type === "long" && e.altKey)) { e.preventDefault(); onDone(v, e.shiftKey ? "up" : "Enter"); }
    else if (e.key === "Tab") { e.preventDefault(); onDone(v, e.shiftKey ? "back" : "Tab"); }
  };
  const list = col.type === "select" ? `sheet-${col.key}` : undefined;
  return (
    <>
      <input className="sm-sheet-in" autoFocus value={v} onChange={(e) => setV(e.target.value)} onKeyDown={keys} onBlur={() => onDone(v)} list={list} aria-label={col.head} />
      {list ? <datalist id={list}>{(col.options || []).map((o) => <option key={String(o.value ?? o)} value={String(o.label ?? o)} />)}</datalist> : null}
    </>
  );
}

export function Sheet({ columns, rows, rowKey = (r) => r.id, onSave, onAdd, readOnly = false, label = "Sheet" }) {
  const [cur, setCur] = useState({ row: 0, col: 0 });
  const [anchor, setAnchor] = useState(null);
  const [edit, setEdit] = useState(null);                       // {first: typed key or null}
  const [marks, setMarks] = useState({});                       // "rowKey:col" -> "saving" | error text
  const box = useRef(null);
  const total = rows.length + (readOnly || !onAdd ? 0 : 1);     // the blank row to type a new one
  const bounds = { rows: Math.max(1, total), cols: columns.length };
  const mark = (k, v) => setMarks((m) => { const n = { ...m }; if (v) n[k] = v; else delete n[k]; return n; });
  const sel = anchor ? { r0: Math.min(anchor.row, cur.row), r1: Math.max(anchor.row, cur.row), c0: Math.min(anchor.col, cur.col), c1: Math.max(anchor.col, cur.col) }
    : { r0: cur.row, r1: cur.row, c0: cur.col, c1: cur.col };

  async function save(r, col, raw) {
    const row = rows[r], c = coerce(raw, col);
    const k = `${row ? rowKey(row) : "new"}:${col.key}`;
    if (c.error) { mark(k, c.error); return; }
    if (row && String(row[col.key] ?? "") === String(c.value)) { mark(k, ""); return; }
    mark(k, "saving");
    try {
      if (row) await onSave(row, col.key, c.value); else await onAdd({ [col.key]: c.value });
      mark(k, "");
    } catch (err) { mark(k, err?.message || "not saved"); }
  }
  async function paste(text) {
    const plan = pastePlan(parseTSV(text), cur, columns, rows.length);
    for (const e of plan.edits) await save(e.row, columns.find((c) => c.key === e.key), e.raw);
    for (const add of plan.adds) {
      const values = {};
      let bad = "";
      for (const [key, raw] of Object.entries(add)) { const c = coerce(raw, columns.find((x) => x.key === key)); if (c.error) bad = c.error; else values[key] = c.value; }
      if (bad) { mark("new:paste", bad); continue; }
      try { await onAdd(values); } catch (err) { mark("new:paste", err?.message || "not added"); }
    }
  }
  function keys(e) {
    if (edit) return;
    const col = columns[cur.col], ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && e.key.toLowerCase() === "c") {
      const block = [];
      for (let r = sel.r0; r <= Math.min(sel.r1, rows.length - 1); r++) block.push(columns.slice(sel.c0, sel.c1 + 1).map((c) => show(rows[r][c.key], c)));
      navigator.clipboard?.writeText(toTSV(block)).catch(() => {});
      e.preventDefault(); return;
    }
    if (ctrl) return;                                            // Ctrl+V comes as a paste event
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab", "Enter", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      if (e.shiftKey && e.key.startsWith("Arrow")) { setAnchor(anchor || cur); setCur(move(cur, e.key, bounds)); return; }
      setAnchor(null); setCur(move(cur, e.key, bounds, e.shiftKey)); return;
    }
    if (readOnly || col.readOnly) return;
    if (e.key === "F2") { e.preventDefault(); setEdit({ first: null }); }
    else if ((e.key === "Delete" || e.key === "Backspace") && cur.row < rows.length) { e.preventDefault(); save(cur.row, col, ""); }
    else if (e.key.length === 1 && !e.altKey) { e.preventDefault(); setEdit({ first: e.key }); }
  }
  function done(value, then) {
    const col = columns[cur.col], r = cur.row;
    setEdit(null);
    if (value !== null) save(r, col, value);
    const next = then === "Enter" ? move(cur, "Enter", bounds) : then === "up" ? move(cur, "ArrowUp", bounds) : then === "Tab" ? move(cur, "Tab", bounds)
      : then === "back" ? move(cur, "Tab", bounds, true) : cur;
    setCur(next);
    setTimeout(() => box.current?.focus(), 0);
  }
  const inSel = (r, c) => r >= sel.r0 && r <= sel.r1 && c >= sel.c0 && c <= sel.c1;
  return (
    <div className="sm-sheet" ref={box} tabIndex={0} role="grid" aria-label={label} onKeyDown={keys}
      onPaste={(e) => { if (edit || readOnly) return; e.preventDefault(); paste(e.clipboardData.getData("text")); }}>
      <table><thead><tr><th className="sm-sheet-n" />{columns.map((c) => <th key={c.key} style={c.width ? { minWidth: c.width } : undefined}>{c.head}</th>)}</tr></thead>
        <tbody>{Array.from({ length: total }, (_, r) => {
          const row = rows[r], id = row ? rowKey(row) : "new";
          return (
            <tr key={id} className={row ? "" : "sm-sheet-new"}><th className="sm-sheet-n">{row ? r + 1 : "+"}</th>
              {columns.map((col, c) => {
                const here = cur.row === r && cur.col === c, m = marks[`${id}:${col.key}`];
                return (
                  <td key={col.key} role="gridcell" aria-selected={here} title={m && m !== "saving" ? m : undefined}
                    className={[here ? "on" : "", inSel(r, c) ? "sel" : "", col.readOnly ? "ro" : "", m === "saving" ? "saving" : m ? "bad" : "", col.type || ""].join(" ")}
                    onMouseDown={(e) => { if (e.shiftKey) setAnchor(anchor || cur); else setAnchor(null); setCur({ row: r, col: c }); }}
                    onDoubleClick={() => { if (!readOnly && !col.readOnly) setEdit({ first: null }); }}>
                    {here && edit ? <Editor col={col} value={edit.first ?? show(row?.[col.key], col)} onDone={done} /> : show(row?.[col.key], col)}
                  </td>
                );
              })}</tr>
          );
        })}</tbody></table>
      {marks["new:paste"] ? <p className="sm-sheet-msg">A pasted row was not added: {marks["new:paste"]}</p> : null}
    </div>
  );
}
