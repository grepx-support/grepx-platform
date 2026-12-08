/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// DataGrid: any list worked like Excel inside the app, built for 10,000s of rows - every product's lists can use it.
// Search every column, filter each by values or a range, sort, resize / move / hide / freeze columns, select ranges
// (sum / average at the foot), copy / paste with Excel (a pasted block past the end adds rows), fill handle, undo / redo,
// lists as dropdowns, totals of money and number columns, and the person's own formula / notes columns. Every change is
// saved to its item through the page's own onSave (the service checks it); a row added at the bottom goes through onAdd.
// Cells not saved turn red with the reason under the grid. Edit selection: the selected rows x columns open in a panel,
// change them there (a whole column at once, or one by one) and put them back in one step (one undo). Same props as the older Sheet:
//   <DataGrid columns={[{ key, head, type: text|long|number|money|date|time|select, options, readOnly, width }]}
//     rows={list} rowKey={(r) => r.id} onSave={(row, key, value) => item?} onAdd={(values) => item} label="Jobs" noun="jobs"
//     describe={(row) => row.job_no} side={<aside …/>} />     describe: how a row is named in Edit selection; side: a panel beside the grid
//     (or side={(rows) => …} - drawn again with the rows as they are now, edits included)
// A row with readOnly: true is shown (greyed) but takes no edits - an information line among the items.
// It opens once with its rows: a different set (another month) is a new DataGrid - give it a key.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseEdit } from "./cells.js";
import { ColumnMenu } from "./ColumnMenu.jsx";
import { EditSelection, labeller } from "./EditSelection.jsx";
import { Footer } from "./Footer.jsx";
import { OwnColumn } from "./OwnColumn.jsx";
import { ownColumns } from "./ownColumns.js";
import { arrange, loadPrefs, moved, savePrefs } from "./prefs.js";
import { EditQueue } from "./saver.js";
import { rangeStats, totals } from "./stats.js";
import { editable as editableOf, positions } from "./selection.js";
import { RowStore } from "./store.js";
import { Toolbar } from "./Toolbar.jsx";
import { valueOf, viewOf } from "./view.js";

const openEngine = () => import("./engine.jsx");
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-");
const typing = (el) => /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName || "");

function usePrefs(label) {
  const name = slug(label);
  const [prefs, set] = useState(() => loadPrefs(name));
  const change = useCallback((p) => set((old) => { const next = { ...old, ...p }; savePrefs(name, next); return next; }), [name]);
  return [prefs, change];
}

export function DataGrid({ columns, rows, rowKey = (r) => r.id, onSave, onAdd, readOnly = false, label = "Grid", noun = "rows", height, describe, side = null, load = openEngine }) {
  const store = useMemo(() => new RowStore(rows, rowKey), []);                  // eslint-disable-line react-hooks/exhaustive-deps -- opens once (see above)
  const [version, setVersion] = useState(0);
  const [marks, setMarks] = useState([]);
  const queue = useMemo(() => new EditQueue({ store, onSave, onAdd, onMarks: setMarks }), [store]); // eslint-disable-line react-hooks/exhaustive-deps
  const [engine, setEngine] = useState(null), [failed, setFailed] = useState("");
  const [prefs, setPrefs] = usePrefs(label);
  const [search, setSearch] = useState(""), [filters, setFilters] = useState({}), [sort, setSort] = useState(null);
  const [menu, setMenu] = useState(null), [ownAt, setOwnAt] = useState(null), [range, setRange] = useState(null);
  const [picked, setPicked] = useState(null), [editing, setEditing] = useState(null);
  const api = useRef(null);
  useEffect(() => store.subscribe(setVersion), [store]);
  useEffect(() => { let gone = false; load().then((m) => { if (!gone) setEngine(m); }, (e) => { if (!gone) setFailed(e?.message || "The grid could not open"); }); return () => { gone = true; }; }, [load]);

  const keyOf = useCallback((r) => store.keyOf(r), [store]);
  const all = useMemo(() => [...columns, ...ownColumns(prefs.own, columns, { Parser: engine?.FormulaParser, notes: prefs.notes, keyOf })],
    [columns, prefs.own, prefs.notes, engine, keyOf]);
  const shown = useMemo(() => arrange(all, prefs), [all, prefs]);
  const view = useMemo(() => viewOf(store.rows, all, { search, filters, sort }), [store, version, all, search, filters, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const sums = useMemo(() => totals(store.rows, view, all), [store, view, all]);
  const editable = !readOnly && !!onSave;
  const canAdd = !readOnly && !!onAdd;

  const cellAt = useCallback((c, r) => {
    const col = shown[c], row = store.rows[view[r]];
    if (!col || !row) return engine.cellOf({ type: "text" }, "", { readOnly: true });
    const lock = readOnly || col.readOnly || row.readOnly || (row.draft ? !canAdd || (col.own && !col.formula) : !editable && !(col.own && !col.formula));
    return engine.cellOf(col, valueOf(row, col), { readOnly: lock, mark: queue.markOf(keyOf(row), col.key)?.kind });
  }, [shown, view, store, engine, queue, keyOf, readOnly, editable, canAdd, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const setNote = (row, col, text) => {
    const k = keyOf(row), line = { ...(prefs.notes[k] || {}), [col.key]: text };
    if (!text) delete line[col.key];
    setPrefs({ notes: { ...prefs.notes, [k]: line } });
  };
  const put = (row, col, raw) => {
    if (!col || !row || col.readOnly || row.readOnly || col.formula) return;          // a read-only row (e.g. a leave line) takes no typing / paste / fill
    if (col.own) { if (!row.draft) setNote(row, col, String(raw ?? "")); return; }
    const p = parseEdit(col, raw);
    if (!p.ok) return queue.mark(keyOf(row), col.key, { kind: "bad", text: p.why });
    queue.clear(keyOf(row), col.key);
    queue.edit(keyOf(row), col.key, p.value);
  };
  const onEdits = (items) => { for (const { col, row, raw } of items) put(store.rows[view[row]], shown[col], raw); };
  const onPasteBlock = ([c0, r0], lines) => {
    lines.forEach((cells, i) => {
      const at = r0 + i;
      if (at < view.length) { cells.forEach((raw, j) => put(store.rows[view[at]], shown[c0 + j], raw)); return; }
      if (!canAdd) return;
      const values = {};
      cells.forEach((raw, j) => { const col = shown[c0 + j]; const p = col && !col.own && !col.readOnly ? parseEdit(col, raw) : null; if (p?.ok && p.value !== "") values[col.key] = p.value; });
      if (Object.keys(values).length) queue.adding(store.addDraft(values));
    });
  };
  const onRange = (rg) => {
    if (!rg || rg.width * rg.height < 2 || rg.width * rg.height > 200000) return setRange(null);
    const vals = [];
    for (let r = rg.y; r < rg.y + rg.height; r++) for (let c = rg.x; c < rg.x + rg.width; c++) { const row = store.rows[view[r]]; if (row && shown[c]) vals.push(valueOf(row, shown[c])); }
    setRange(rangeStats(vals));
  };
  const go = (m) => {
    const i = store.at(m.rowKey);
    let r = view.indexOf(i);
    if (r < 0) { setSearch(""); setFilters({}); r = i; }
    api.current?.go(Math.max(0, shown.findIndex((c) => c.key === m.key)), Math.max(0, r));
  };
  const keys = (e) => {
    if (!(e.ctrlKey || e.metaKey) || typing(e.target)) return;
    const k = e.key.toLowerCase();
    if (k === "z" && !e.shiftKey) { e.preventDefault(); queue.undo(); } else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); queue.redo(); }
  };
  const saveOwn = (col) => { setPrefs({ own: prefs.own.some((o) => o.key === col.key) ? prefs.own.map((o) => (o.key === col.key ? col : o)) : [...prefs.own, col] }); setOwnAt(null); };
  const rowLabel = (k) => { const i = store.at(k); const r = view.indexOf(i); return `Row ${(r < 0 ? i : r) + 1}`; };
  const menuCol = menu && shown[menu.c];
  const pos = picked ? positions(picked, { count: view.length, width: shown.length }) : null;
  const cells = pos ? pos.rows.length * pos.cols.length : 0;
  const openEdit = () => {
    const sel = editableOf(pos, { rowAt: (i) => store.rows[view[i]], shown });
    if (sel.items.length && sel.cols.length) setEditing(sel);
  };

  return (
    <div className="gx-grid" onKeyDownCapture={keys}>
      <Toolbar label={label} search={search} onSearch={setSearch} filters={filters} sort={sort} all={all}
        onFilter={(k, f) => setFilters((o) => { const n = { ...o }; if (f) n[k] = f; else delete n[k]; return n; })} onSort={setSort}
        canUndo={queue.past.length > 0} canRedo={queue.future.length > 0} onUndo={() => queue.undo()} onRedo={() => queue.redo()}
        prefs={prefs} onPrefs={setPrefs} onAddColumn={(e) => setOwnAt({ at: { x: (e?.clientX ?? 200) - 300, y: (e?.clientY ?? 120) + 16 } })}
        onEditSelection={editable && cells > 1 ? openEdit : null} selected={pos ? `${pos.rows.length} × ${pos.cols.length}` : ""} />
      <div className={`gx-grid-main ${side ? "with-side" : ""}`}>
      <div className="gx-grid-box" style={height ? { height } : undefined}>
        {failed ? <p className="gx-grid-msg">{failed}</p> : !engine ? <p className="gx-grid-msg muted">Opening…</p> : (
          <engine.GridView columns={shown} count={view.length} cellAt={cellAt} onEdits={onEdits} onPasteBlock={onPasteBlock}
            onAppend={canAdd ? () => queue.store.addDraft() : undefined} freeze={prefs.freeze} api={api} readOnly={readOnly && !prefs.own.length}
            onHeaderMenu={(c, b) => setMenu({ c, at: { x: b.x, y: b.y + b.height } })} onRange={onRange} onSelect={setPicked}
            onResize={(key, w) => setPrefs({ widths: { ...prefs.widths, [key]: w } })} onMoved={(f, t) => setPrefs({ order: moved(shown, all, f, t) })} />)}
      </div>
      {typeof side === "function" ? side(store.rows) : side}
      </div>
      <Footer shown={view.length} total={store.rows.length} noun={noun} sums={sums} columns={all} range={range} readOnly={readOnly}
        marks={marks.map((m) => ({ ...m, label: rowLabel(m.rowKey) }))} onGo={go} />
      {menuCol ? <ColumnMenu col={menuCol} at={menu.at} rows={store.rows} get={valueOf} sort={sort} filter={filters[menuCol.key]}
        onSort={(s) => { setSort(s); setMenu(null); }} onFilter={(f) => { setFilters((o) => { const n = { ...o }; if (f) n[menuCol.key] = f; else delete n[menuCol.key]; return n; }); setMenu(null); }}
        onHide={() => { setPrefs({ hidden: [...prefs.hidden, menuCol.key] }); setMenu(null); }} onFreeze={() => { setPrefs({ freeze: menu.c + 1 }); setMenu(null); }}
        onEditOwn={() => { setOwnAt({ at: menu.at, start: prefs.own.find((o) => o.key === menuCol.key) }); setMenu(null); }}
        onRemoveOwn={() => { setPrefs({ own: prefs.own.filter((o) => o.key !== menuCol.key) }); setMenu(null); }} onClose={() => setMenu(null)} /> : null}
      {editing ? <EditSelection items={editing.items} cols={editing.cols} get={valueOf} noun={noun} label={describe || labeller(shown, valueOf)}
        skipped={{ rows: editing.skippedRows, cols: editing.skippedCols }} onClose={() => setEditing(null)}
        onApply={(changes) => queue.editMany(changes.map((c) => ({ rowKey: keyOf(c.row), key: c.key, value: c.value })))} /> : null}
      {ownAt ? <OwnColumn at={ownAt.at} start={ownAt.start} columns={columns} rows={store.rows} Parser={engine?.FormulaParser} onSave={saveOwn} onClose={() => setOwnAt(null)} /> : null}
    </div>
  );
}
