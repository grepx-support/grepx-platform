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
// change them there (a whole column at once, or one by one, or paste a block from Excel) and put them back in one step
// (one undo). One row opens whole: double-click its row number or any read-only (grey) cell, or "Edit row" / Ctrl+E on
// any of its cells - a form in sections (below), read-only fields shown as text.
// Rows picked together (row numbers with Shift / Ctrl, or a block down a column) get a bar floating over the grid's foot
// (nothing above it moves): Edit them all, and the page's
// own rowActions [{ label | (rows) => label, run(rows, grid), off?(rows) -> why not, danger?, single? }] (also on the
// right-click menu; single: only for one row, and offered in its form too).
// Right-click: Copy, Cut, Paste, Edit, Add a row, Duplicate, Clear - as in Excel (the keys work too); "+ Row" adds one.
// New rows are drafts: tinted, kept on this browser, sent through onAdd only on Save (Ctrl+S) - the service gives the number. Same props as the older Sheet:
//   <DataGrid columns={[{ key, head, type: text|long|number|money|date|time|select, options, readOnly, width }]}
//     rows={list} rowKey={(r) => r.id} onSave={(row, key, value) => item?} onAdd={(values) => item} label="Jobs" noun="jobs"
//     describe={(row) => row.job_no} side={<aside …/>} />     describe: how a row is named in Edit selection; side: a panel beside the grid
//     (or side={(rows) => …} - drawn again with the rows as they are now, edits included)
//     A row's form (RowForm, laid out like an Apple settings sheet): columns go to sections by col.group (inForm: false
//     leaves one out), heading={(row) => ({ title, subtitle, status: { label, color } })} its header, about={(row) =>
//     [{ label, value, group?, key?, role?: "alert" }] or a Promise}: read-only lines, its id (key) and what is missing (alert)
// For a busy day (500 jobs): quick={[{ id, label, one?, items: [{ id, label, test(row), tone? }] }]} chips with counts
// (initialQuick picks some at start), groupable={["pickup_date", "driver_id"]} "Group by" with heading lines that fold
// (groupNote(rows) -> words on each heading), rowTone={(row) => "warn" | "bad" | "muted" | "good" | ""} a light tint per row,
// Compact rows, Views (saved ways of looking: mine on this device, the admin's for everyone via shared={useSharedViews(place)}),
// actions={[{ label, title, run: (grid) => {} }]} extra buttons; grid.goTo(rowKey) scrolls to a row.
// A row with readOnly: true is shown (greyed) but takes no edits - an information line among the items.
// It opens once with its rows: a different set (another month) is a new DataGrid - give it a key.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseEdit } from "./cells.js";
import { asText, copyOf, toClear } from "./clip.js";
import { ColumnMenu } from "./ColumnMenu.jsx";
import { ContextMenu } from "./ContextMenu.jsx";
import { EditSelection, labeller } from "./EditSelection.jsx";
import { RowForm } from "./RowForm.jsx";
import { DraftBar } from "./DraftBar.jsx";
import { SelectionBar } from "./SelectionBar.jsx";
import { Footer } from "./Footer.jsx";
import { grouped, isHead } from "./groups.js";
import { QuickBar } from "./QuickBar.jsx";
import { counts as quickCounts, passes } from "./quick.js";
import { snapshot, withView, without } from "./views.js";
import { OwnColumn } from "./OwnColumn.jsx";
import { ownColumns } from "./ownColumns.js";
import { arrange, loadDrafts, loadPrefs, moved, saveDrafts, savePrefs } from "./prefs.js";
import { EditQueue } from "./saver.js";
import { rangeStats, totals } from "./stats.js";
import { editable as editableOf, positions, tsv } from "./selection.js";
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

const NO_SHARED = { list: [], canSet: false, save: async () => {} }, NONE = [], NOTHING = {};

export function DataGrid({ columns, rows, rowKey = (r) => r.id, onSave, onAdd, readOnly = false, label = "Grid", noun = "rows", height, describe, side = null,
  quick = NONE, initialQuick = NOTHING, groupable = NONE, groupNote = null, rowTone = null, actions = NONE, shared = NO_SHARED, about = null, heading = null, rowActions = NONE, load = openEngine }) {
  const store = useMemo(() => new RowStore(rows, rowKey, { kept: loadDrafts(slug(label)), keep: (d) => saveDrafts(slug(label), d) }), []); // eslint-disable-line react-hooks/exhaustive-deps -- opens once (see above)
  const [version, setVersion] = useState(0);
  const [marks, setMarks] = useState([]);
  const queue = useMemo(() => new EditQueue({ store, onSave, onAdd, onMarks: setMarks }), [store]); // eslint-disable-line react-hooks/exhaustive-deps
  const [engine, setEngine] = useState(null), [failed, setFailed] = useState("");
  const [prefs, setPrefs] = usePrefs(label);
  const [search, setSearch] = useState(""), [filters, setFilters] = useState({}), [sort, setSort] = useState(null);
  const [menu, setMenu] = useState(null), [ownAt, setOwnAt] = useState(null), [range, setRange] = useState(null);
  const [picked, setPicked] = useState(null), [editing, setEditing] = useState(null);
  const [quickOn, setQuickOn] = useState(initialQuick), [groupBy, setGroupBy] = useState(""), [folded, setFolded] = useState(() => new Set());
  const [current, setCurrent] = useState(""), [ctx, setCtx] = useState(null), [savingNew, setSavingNew] = useState(false);
  const api = useRef(null);
  useEffect(() => store.subscribe(setVersion), [store]);
  useEffect(() => { let gone = false; load().then((m) => { if (!gone) setEngine(m); }, (e) => { if (!gone) setFailed(e?.message || "The grid could not open"); }); return () => { gone = true; }; }, [load]);

  const keyOf = useCallback((r) => store.keyOf(r), [store]);
  const all = useMemo(() => [...columns, ...ownColumns(prefs.own, columns, { Parser: engine?.FormulaParser, notes: prefs.notes, keyOf })],
    [columns, prefs.own, prefs.notes, engine, keyOf]);
  const shown = useMemo(() => arrange(all, prefs), [all, prefs]);
  const base = useMemo(() => viewOf(store.rows, all, { search, filters, sort }), [store, version, all, search, filters, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const view = useMemo(() => (quick.length ? base.filter((i) => store.rows[i].draft || passes(store.rows[i], quick, quickOn)) : base), [base, quick, quickOn, store]);
  const qCounts = useMemo(() => (quick.length ? quickCounts(store.rows, base, quick, quickOn) : null), [base, quick, quickOn, store]);
  const groupCol = groupBy ? all.find((c) => c.key === groupBy) : null;
  const lines = useMemo(() => grouped(store.rows, view, groupCol, valueOf, folded, groupNote), [store, view, groupCol, folded, groupNote, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const rowAt = useCallback((r) => (isHead(lines[r]) || lines[r] === undefined ? null : store.rows[lines[r]]), [lines, store]);
  const sums = useMemo(() => totals(store.rows, view, all), [store, view, all]);
  const editable = !readOnly && !!onSave;
  const canAdd = !readOnly && !!onAdd;

  const cellAt = useCallback((c, r) => {
    const line = lines[r];
    if (isHead(line)) return engine.cellOf({ type: "text" }, c === 0 ? `${line.folded ? "▸" : "▾"} ${line.label} · ${line.count.toLocaleString()} ${noun}${line.note ? ` · ${line.note}` : ""}` : "", { readOnly: true, head: true });
    const col = shown[c], row = rowAt(r);
    if (!col || !row) return engine.cellOf({ type: "text" }, "", { readOnly: true });
    const lock = readOnly || col.readOnly || row.readOnly || (row.draft ? !canAdd || (col.own && !col.formula) : !editable && !(col.own && !col.formula));
    return engine.cellOf(col, valueOf(row, col), { readOnly: lock, mark: queue.markOf(keyOf(row), col.key)?.kind, tone: row.draft ? "draft" : rowTone ? rowTone(row) : "" });
  }, [shown, lines, rowAt, engine, queue, keyOf, readOnly, editable, canAdd, rowTone, noun, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const fold = (r) => {
    const line = lines[r];
    if (!isHead(line)) return;
    setFolded((f) => { const n = new Set(f); if (n.has(line.group)) n.delete(line.group); else n.add(line.group); return n; });
  };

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
  const onEdits = (items) => { for (const { col, row, raw } of items) put(rowAt(row), shown[col], raw); };
  const onPasteBlock = ([c0, r0], lines) => {
    lines.forEach((cells, i) => {
      const at = r0 + i;
      if (at < lines.length) { cells.forEach((raw, j) => put(rowAt(at), shown[c0 + j], raw)); return; }
      if (!canAdd) return;
      const values = {};
      cells.forEach((raw, j) => { const col = shown[c0 + j]; const p = col && !col.own && !col.readOnly ? parseEdit(col, raw) : null; if (p?.ok && p.value !== "") values[col.key] = p.value; });
      if (Object.keys(values).length) store.addDraft(values);
    });
  };
  const onRange = (rg) => {
    if (!rg || rg.width * rg.height < 2 || rg.width * rg.height > 200000) return setRange(null);
    const vals = [];
    for (let r = rg.y; r < rg.y + rg.height; r++) for (let c = rg.x; c < rg.x + rg.width; c++) { const row = rowAt(r); if (row && shown[c]) vals.push(valueOf(row, shown[c])); }
    setRange(rangeStats(vals));
  };
  const go = (m) => {
    const i = store.at(m.rowKey);
    let r = lines.indexOf(i);
    if (r < 0) { setSearch(""); setFilters({}); setQuickOn({}); setGroupBy(""); r = i; }
    api.current?.go(Math.max(0, shown.findIndex((c) => c.key === m.key)), Math.max(0, r));
  };
  const grid = { goTo: (rowKey) => go({ rowKey, key: shown[0]?.key }), rows: () => store.rows, shown: () => lines.filter((l) => !isHead(l)).map((i) => store.rows[i]) };
  const look = () => snapshot({ search, filters, sort, quick: quickOn, groupBy, hidden: prefs.hidden, order: prefs.order, dense: !!prefs.dense });
  const openView = (v, who) => {
    const st = v.state || {};
    setSearch(st.search || ""); setFilters(st.filters || {}); setSort(st.sort || null); setQuickOn(st.quick || {}); setGroupBy(st.groupBy || ""); setFolded(new Set());
    setPrefs({ hidden: st.hidden || [], order: st.order || [], dense: !!st.dense });
    setCurrent(`${who}:${v.name}`);
  };
  const saveView = (name, everyone) => {
    if (everyone) shared.save(withView(shared.list, name, look()));
    else setPrefs({ views: withView(prefs.views || [], name, look()) });
    setCurrent(`${everyone ? "shared" : "mine"}:${name}`);
  };
  const removeView = (name, who) => { if (who === "shared") shared.save(without(shared.list, name)); else setPrefs({ views: without(prefs.views || [], name) }); };
  const keys = (e) => {
    if (!(e.ctrlKey || e.metaKey) || typing(e.target)) return;
    const k = e.key.toLowerCase();
    if (k === "s") { e.preventDefault(); saveNew(); return; }
    if (k === "e" && (editable || canAdd) && pos && cells) { e.preventDefault(); openEdit(); return; }
    if (k === "z" && !e.shiftKey) { e.preventDefault(); queue.undo(); } else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); queue.redo(); }
  };
  const saveOwn = (col) => { setPrefs({ own: prefs.own.some((o) => o.key === col.key) ? prefs.own.map((o) => (o.key === col.key ? col : o)) : [...prefs.own, col] }); setOwnAt(null); };
  const rowLabel = (k) => { const i = store.at(k); const r = lines.indexOf(i); return `Row ${(r < 0 ? i : r) + 1}`; };
  const menuCol = menu && shown[menu.c];
  const pos = picked ? positions(picked, { count: lines.length, width: shown.length }) : null;
  const cells = pos ? pos.rows.length * pos.cols.length : 0;
  const openRows = (rowsAt, cols) => {
    const sel = editableOf({ rows: rowsAt.filter((r) => rowAt(r)), cols }, { rowAt, shown });
    const whole = sel.items.length === 1 && cols.length === shown.length;               // one row, every column: its form, read-only fields too
    if (sel.items.length && (sel.cols.length || whole)) setEditing(whole ? { ...sel, all: shown.filter((c) => !c.own) } : sel);
  };
  const everyCol = shown.map((_, i) => i);
  const openEdit = () => (cells === 1 ? openRows(pos.rows, everyCol) : openRows(pos.rows, pos.cols));     // one cell: its whole row
  const openRow = (r) => { const row = rowAt(r); if (row && (row.draft ? canAdd : editable)) openRows([r], everyCol); };
  const drafts = store.drafts();
  // the rows picked together and the page's actions on them (the bar above the grid, the right-click menu, a row's form)
  const saved = (list) => list.filter((r) => r && !r.readOnly && !r.draft);
  const actionsOn = (list, inForm = false) => rowActions.filter((a) => (a.single ? list.length === 1 : !inForm)).map((a) => ({
    label: typeof a.label === "function" ? a.label(list) : a.label, danger: a.danger, title: a.title,
    off: !list.length ? "Pick saved rows first" : a.off?.(list) || "", run: () => a.run(list, grid) }));
  const pickedRows = pos && (picked.rows.length || pos.rows.length > 1) ? pos.rows.map(rowAt).filter(Boolean) : [];
  const unpick = () => { api.current?.clear?.(); setPicked(null); };
  const saveNew = async () => { if (!drafts.length || savingNew) return; setSavingNew(true); try { await queue.saveDrafts(); } finally { setSavingNew(false); } };

  // the right-click menu: on the selection when the click is inside it, else on the cell clicked
  const target = (c, r) => (pos && pos.rows.includes(r) && pos.cols.includes(c) ? pos : { rows: [r], cols: [c] });
  const rowsOf = (t) => t.rows.map(rowAt).filter(Boolean), colsOf = (t) => t.cols.map((i) => shown[i]).filter(Boolean);
  const write = async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } };
  const clear = (t) => queue.editMany(toClear(rowsOf(t), colsOf(t)).map(({ row, col }) => ({ rowKey: keyOf(row), key: col.key, value: "" })));
  const addRow = (values = {}) => { store.addDraft(values); setTimeout(() => api.current?.go(0, lines.length), 0); };
  const menuItems = (t) => {
    const many = rowsOf(t).length, cellsN = t.rows.length * t.cols.length;
    const no = (why) => (editable ? "" : why);
    return [
      { label: "Copy", keys: "Ctrl+C", run: () => write(asText(rowsOf(t), colsOf(t), valueOf)) },
      { label: "Cut", keys: "Ctrl+X", off: no("This sheet is view only"), run: async () => { await write(asText(rowsOf(t), colsOf(t), valueOf)); clear(t); } },
      { label: "Paste", keys: "Ctrl+V", off: no("This sheet is view only"), run: async () => { try { onPasteBlock([t.cols[0], t.rows[0]], tsv(await navigator.clipboard.readText())); } catch { /* the browser said no: Ctrl+V still works */ } } },
      { line: true },
      { label: cellsN === 1 || t.cols.length === shown.length ? (many === 1 ? "Edit row…" : `Edit ${many} rows…`) : "Edit selection…", keys: "Ctrl+E", off: no("View only") || (many ? "" : "Nothing to edit here"),
        run: () => (cellsN === 1 ? openRows(t.rows, everyCol) : openRows(t.rows, t.cols)) },
      { label: "Add a row", off: canAdd ? "" : "Rows cannot be added here", run: () => addRow() },
      { label: many > 1 ? `Duplicate ${many} rows` : "Duplicate row", off: canAdd ? (many ? "" : "Nothing to copy here") : "Rows cannot be added here",
        run: () => rowsOf(t).filter((r) => !r.readOnly).forEach((r) => addRow(copyOf(r, all, valueOf))) },
      { line: true },
      { label: "Clear cells", keys: "Delete", off: no("This sheet is view only"), run: () => clear(t) },
      ...(rowActions.length ? [{ line: true }, ...actionsOn(saved(rowsOf(t)))] : []),
    ];
  };

  return (
    <div className="gx-grid" onKeyDownCapture={keys}>
      <Toolbar label={label} search={search} onSearch={setSearch} filters={filters} sort={sort} all={all}
        onFilter={(k, f) => setFilters((o) => { const n = { ...o }; if (f) n[k] = f; else delete n[k]; return n; })} onSort={setSort}
        canUndo={queue.past.length > 0} canRedo={queue.future.length > 0} onUndo={() => queue.undo()} onRedo={() => queue.redo()}
        prefs={prefs} onPrefs={setPrefs} onAddColumn={(e) => setOwnAt({ at: { x: (e?.clientX ?? 200) - 300, y: (e?.clientY ?? 120) + 16 } })}
        onEditSelection={editable && cells ? openEdit : null} selected={!pos ? "" : cells === 1 ? "row" : `${pos.rows.length} × ${pos.cols.length}`}
        groupable={groupable.map((k) => all.find((c) => c.key === k)).filter(Boolean)} groupBy={groupBy} onGroup={(k) => { setGroupBy(k); setFolded(new Set()); }}
        views={{ mine: prefs.views || [], shared: shared.list, canShare: shared.canSet, current, onOpen: openView, onSave: saveView, onRemove: removeView }}
        actions={actions.map((a) => ({ ...a, run: () => a.run(grid) }))} onAddRow={canAdd ? () => addRow() : null} />
      <DraftBar count={drafts.length} saving={savingNew} noun={noun} onSave={saveNew} onDiscard={() => queue.discard()} />
      <QuickBar groups={quick} on={quickOn} counts={qCounts} onChange={(n) => { setQuickOn(n); setCurrent(""); }} />
      <div className={`gx-grid-main ${side ? "with-side" : ""}`}>
      <div className="gx-grid-box" style={height ? { height } : undefined}>
        {failed ? <p className="gx-grid-msg">{failed}</p> : !engine ? <p className="gx-grid-msg muted">Opening…</p> : (
          <engine.GridView columns={shown} count={lines.length} cellAt={cellAt} onCellClick={(c, r) => fold(r)} onOpenRow={editable || canAdd ? openRow : undefined}
            onContext={(c, r, x, y) => { if (rowAt(r) || isHead(lines[r])) setCtx({ x, y, t: target(c, r) }); }} rowHeight={prefs.dense ? 28 : 34} onEdits={onEdits} onPasteBlock={onPasteBlock}
            onAppend={canAdd ? () => queue.store.addDraft() : undefined} freeze={prefs.freeze} api={api} readOnly={readOnly && !prefs.own.length}
            onHeaderMenu={(c, b) => setMenu({ c, at: { x: b.x, y: b.y + b.height } })} onRange={onRange} onSelect={setPicked}
            onResize={(key, w) => setPrefs({ widths: { ...prefs.widths, [key]: w } })} onMoved={(f, t) => setPrefs({ order: moved(shown, all, f, t) })} />)}
          <SelectionBar count={pickedRows.length} noun={noun} actions={actionsOn(saved(pickedRows))} onClear={unpick}
            onEdit={editable && pickedRows.some((r) => !r.readOnly) ? () => openRows(pos.rows, picked.rows.length || pos.rows.length === 1 ? everyCol : pos.cols) : null} />
      </div>
      {typeof side === "function" ? side(store.rows) : side}
      </div>
      <Footer shown={view.length} total={store.rows.length} noun={noun} sums={sums} columns={all} range={range} readOnly={readOnly} waiting={drafts.length}
        marks={marks.map((m) => ({ ...m, label: rowLabel(m.rowKey) }))} onGo={go} />
      {menuCol ? <ColumnMenu col={menuCol} at={menu.at} rows={store.rows} get={valueOf} sort={sort} filter={filters[menuCol.key]}
        onSort={(s) => { setSort(s); setMenu(null); }} onFilter={(f) => { setFilters((o) => { const n = { ...o }; if (f) n[menuCol.key] = f; else delete n[menuCol.key]; return n; }); setMenu(null); }}
        onHide={() => { setPrefs({ hidden: [...prefs.hidden, menuCol.key] }); setMenu(null); }} onFreeze={() => { setPrefs({ freeze: menu.c + 1 }); setMenu(null); }}
        onEditOwn={() => { setOwnAt({ at: menu.at, start: prefs.own.find((o) => o.key === menuCol.key) }); setMenu(null); }}
        onRemoveOwn={() => { setPrefs({ own: prefs.own.filter((o) => o.key !== menuCol.key) }); setMenu(null); }} onClose={() => setMenu(null)} /> : null}
      {editing?.all ? <RowForm row={editing.items[0]} cols={editing.cols} all={editing.all} get={valueOf} heading={heading} about={about} noun={noun}
        label={describe || labeller(shown, valueOf)} actions={actionsOn(saved(editing.items), true)} onClose={() => setEditing(null)}
        onApply={(changes) => queue.editMany(changes.map((c) => ({ rowKey: keyOf(c.row), key: c.key, value: c.value })))} /> : null}
      {editing && !editing.all ? <EditSelection items={editing.items} cols={editing.cols} get={valueOf} noun={noun} label={describe || labeller(shown, valueOf)}
        skipped={{ rows: editing.skippedRows, cols: editing.skippedCols }} onClose={() => setEditing(null)}
        onApply={(changes) => queue.editMany(changes.map((c) => ({ rowKey: keyOf(c.row), key: c.key, value: c.value })))} /> : null}
      {ctx ? <ContextMenu at={ctx} items={menuItems(ctx.t)} onClose={() => setCtx(null)} /> : null}
      {ownAt ? <OwnColumn at={ownAt.at} start={ownAt.start} columns={columns} rows={store.rows} Parser={engine?.FormulaParser} onSave={saveOwn} onClose={() => setOwnAt(null)} /> : null}
    </div>
  );
}
