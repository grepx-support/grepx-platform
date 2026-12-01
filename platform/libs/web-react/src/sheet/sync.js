/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Keeps a Sheet and the app the same, whatever the user does in the grid (typing, paste, fill, formulas, sort, undo):
// a changed cell in an item's column is saved to that item through the page's onSave, a filled-in blank row becomes a
// new item through onAdd, a formula's result is saved as a value (again when it recalculates), read-only columns go
// back to the item's value, and the user's own columns are kept by item. Cells that could not be saved stay marked.
// The engine is a port (read / formula / write) so this is tested without a browser:
//   new SheetSync({ engine, columns, rows, rowKey, onSave, onAdd, name, onMarks })   then .changed(id, params), .calculated()
import { FIRST, cellsOf, fromCell, styleOf, toCell, touched } from "./book.js";
import { loadOwn, putOwn, saveOwn } from "./own.js";
import { ROW_MOVES, RowKeys } from "./rowkeys.js";

export const VALUES = "sheet.mutation.set-range-values";
const MOVE_RANGE = "sheet.mutation.move-range";
const same = (a, b) => String(a ?? "") === String(b ?? "");

export class SheetSync {
  constructor({ engine, columns, rows, rowKey, onSave, onAdd, name = "sheet", onMarks = () => {}, store, wait = 120 }) {
    Object.assign(this, { engine, columns, rowKey, onSave, onAdd, name, onMarks, store, wait });
    this.items = new Map(rows.map((r) => [rowKey(r), r]));
    this.keys = new RowKeys(rows.map(rowKey));
    this.own = loadOwn(name, store);
    this.marks = new Map();                                    // "key|col" -> {item, col, text, kind: bad | needs | saving}
    this.formulas = new Set();                                 // "key|col" of item cells holding a formula
    this.pending = new Set();
    this.chains = new Map();
    this.timer = null;
  }

  /** An engine change (mutation id + params). */
  changed(id, p = {}) {
    if (id === VALUES) touched(p.cellValue).forEach(([r, c]) => this.queue(r, c));
    else if (id === MOVE_RANGE) [p.from?.value, p.to?.value].forEach((m) => touched(m).forEach(([r, c]) => this.queue(r, c)));
    else if (id === ROW_MOVES.REORDER) {
      if (p.range.startColumn <= 0 && p.range.endColumn >= this.columns.length - 1) { this.keys.reorder(p.order); this.ownFromSheet(); }
      else cellsOf(p.range).forEach(([r, c]) => this.queue(r, c));
    } else if (id === ROW_MOVES.INSERT) this.keys.insert(p.range);
    else if (id === ROW_MOVES.REMOVE) this.keys.remove(p.range);
    else if (id === ROW_MOVES.MOVE) this.keys.move(p.sourceRange, p.targetRange);
    else return;
    this.report();
  }

  /** The formulas recalculated: their item cells' new results are saved. */
  calculated() {
    for (const id of this.formulas) {
      const [key, colKey] = id.split("|"), r = this.keys.rowOf(this.keyOf(key)), c = this.columns.findIndex((x) => x.key === colKey);
      if (r < 0 || c < 0 || !this.engine.formula(r, c)) { this.formulas.delete(id); continue; }
      const col = this.columns[c], got = fromCell(this.engine.read(r, c), col), item = this.items.get(this.keyOf(key));
      if (!got.error && item && !same(item[col.key], got.value)) this.save(this.keyOf(key), col, got.value);
    }
  }

  queue(r, c) {
    if (r < FIRST) return;
    this.pending.add(`${r}:${c}`);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), this.wait);
  }

  flush() {
    const rows = new Map();
    for (const rc of this.pending) { const [r, c] = rc.split(":").map(Number); rows.set(r, [...(rows.get(r) || []), c]); }
    this.pending.clear();
    let ownChanged = false;
    for (const [r, cols] of rows) {
      const key = this.keys.at(r);
      if (key === undefined || typeof key === "object") { if (cols.some((c) => c < this.columns.length)) this.add(r); continue; }
      for (const c of cols) {
        if (c >= this.columns.length) { this.own = putOwn(this.own, key, c - this.columns.length, this.cell(r, c)); ownChanged = true; continue; }
        this.edit(key, r, this.columns[c], c);
      }
    }
    if (ownChanged) saveOwn(this.name, this.own, this.store);
    this.report();
  }

  edit(key, r, col, c) {
    const item = this.items.get(key);
    if (col.readOnly) { this.engine.write(r, c, { v: toCell(item?.[col.key], col), s: styleOf(col) }); return; }
    if (this.engine.formula(r, c)) { this.formulas.add(`${key}|${col.key}`); return; }           // saved once it has calculated
    const got = fromCell(this.engine.read(r, c), col);
    if (got.error) this.mark(key, col, got.error, "bad");
    else if (item && same(item[col.key], got.value)) this.mark(key, col);
    else this.save(key, col, got.value);
  }

  save(key, col, value) {
    this.mark(key, col, "saving", "saving");
    const run = async () => {
      const item = this.items.get(key);
      try {
        const back = await this.onSave(item, col.key, value);
        this.items.set(key, back && typeof back === "object" ? { ...item, ...back } : { ...item, [col.key]: value });
        this.mark(key, col);
        this.refresh(key);
      } catch (err) { this.mark(key, col, err?.message || "not saved", "bad"); }
      this.report();
    };
    const next = (this.chains.get(key) || Promise.resolve()).then(run);
    this.chains.set(key, next);
    return next;
  }

  /** A blank row with something typed in: becomes a new item once it has what the service needs (until then: marked). */
  async add(r) {
    const values = {}, bad = [];
    this.columns.forEach((col, c) => {
      if (col.readOnly) return;
      const got = fromCell(this.engine.read(r, c), col);
      if (got.error) bad.push(got.error); else if (got.value !== "") values[col.key] = got.value;
    });
    const token = this.keys.at(r);
    if (typeof token === "object") { token.again = true; return; }                     // already being added: once more after
    if (!Object.keys(values).length) return;
    const draft = { draft: true };
    this.keys.set(r, draft);
    if (bad.length) { this.keys.set(r, undefined); this.markNew(draft, r, bad.join("; ")); this.report(); return; }
    try {
      const made = await this.onAdd(values);
      const key = made ? this.rowKey(made) : undefined, at = this.keys.rowOf(draft);
      this.marks.delete(`new|${r}`);
      if (key === undefined) { if (at >= 0) this.keys.set(at, undefined); return; }
      this.items.set(key, made);
      if (at >= 0) { this.keys.set(at, key); this.refresh(key); }
      if (draft.again && at >= 0) this.columns.forEach((_, c) => this.queue(at, c));
    } catch (err) {
      const at = this.keys.rowOf(draft);
      if (at >= 0) this.keys.set(at, undefined);
      this.markNew(draft, at, err?.message || "not added");
    }
    this.report();
  }

  /** The item's read-only cells (number, state...) shown from what the service has now. */
  refresh(key) {
    const r = this.keys.rowOf(key), item = this.items.get(key);
    if (r < 0 || !item) return;
    this.columns.forEach((col, c) => { if (col.readOnly) this.engine.write(r, c, { v: toCell(item[col.key], col), s: styleOf(col) }); });
  }

  ownFromSheet() {
    let own = {};
    this.keys.keys.forEach((key, i) => {
      if (key === undefined || typeof key === "object") return;
      for (let j = 0; j < (this.engine.ownCols ?? 10); j++) own = putOwn(own, key, j, this.cell(i + FIRST, this.columns.length + j));
    });
    this.own = own;
    saveOwn(this.name, own, this.store);
  }

  cell(r, c) { const f = this.engine.formula(r, c); return f ? { f } : { v: this.engine.read(r, c) }; }
  keyOf(s) { for (const k of this.items.keys()) if (String(k) === s) return k; return s; }

  mark(key, col, text = "", kind = "bad") {
    const id = `${key}|${col.key}`, was = this.marks.get(id);
    if (text) this.marks.set(id, { key, col, text, kind }); else this.marks.delete(id);
    const r = this.keys.rowOf(key), c = this.columns.indexOf(col), bad = !!text && kind === "bad";
    if (r >= 0 && c >= 0 && bad !== (was?.kind === "bad")) this.engine.write(r, c, { s: styleOf(col, bad) });
  }
  markNew(_draft, r, text) { this.marks.set(`new|${r}`, { row: r, text, kind: "needs" }); }

  /** What is marked now, for the status line: [{row, col, head, text, kind}] (row as the user sees it, 1 = the heads). */
  list() {
    return [...this.marks.values()].map((m) => m.row !== undefined ? { row: m.row + 1, head: "", text: m.text, kind: m.kind }
      : { row: this.keys.rowOf(m.key) + 1, col: this.columns.indexOf(m.col), head: m.col.head, text: m.text, kind: m.kind }).sort((a, b) => a.row - b.row);
  }
  report() { this.onMarks(this.list()); }
  dispose() { clearTimeout(this.timer); }
}
