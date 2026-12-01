/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Sheet: whatever the user does in the spreadsheet (type, paste, fill, formulas, sort, insert / delete rows, undo) the
// app's items stay the same as the sheet - cells saved to their item, blank rows added, read-only cells put back, the
// user's own columns kept by item, refusals marked. The engine is faked; Univer itself is not loaded in tests.
import { describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { coerce, show } from "../src/sheet/grid.js";
import { BLANK_ROWS, FIRST, fromCell, serialDate, serialTime, touched, workbook } from "../src/sheet/book.js";
import { RowKeys } from "../src/sheet/rowkeys.js";
import { loadOwn, putOwn, saveOwn } from "../src/sheet/own.js";
import { SheetSync, VALUES } from "../src/sheet/sync.js";
import { Sheet } from "../src/sheet/Sheet.jsx";

const COLS = [{ key: "date", head: "Date", type: "date" }, { key: "time", head: "Time", type: "time" }, { key: "driver", head: "Driver", type: "select", options: [{ value: "d1", label: "Adrian" }, { value: "d2", label: "Kenny" }] },
  { key: "amt", head: "Sales Amt", type: "money" }, { key: "no", head: "Job", readOnly: true }];
const ROWS = [{ id: "a", date: "2026-12-01", time: "06:30", driver: "d1", amt: 60, no: "J-1" }, { id: "b", date: "2026-12-02", time: "09:00", driver: "d2", amt: 80, no: "J-2" }];

/** A fake engine: cells in a map, formulas as given. */
function fakeEngine(rows = ROWS) {
  const cells = new Map(), formulas = new Map(), writes = [];
  const data = workbook({ id: "t", name: "T", columns: COLS, rows, rowKey: (r) => r.id });
  for (const [r, line] of Object.entries(Object.values(data.sheets)[0].cellData)) for (const [c, cell] of Object.entries(line)) if ("v" in cell) cells.set(`${r}:${c}`, cell.v);
  return {
    ownCols: 2, cells, formulas, writes,
    read: (r, c) => cells.get(`${r}:${c}`) ?? null,
    formula: (r, c) => formulas.get(`${r}:${c}`) || "",
    write(r, c, cell) { writes.push([r, c, cell]); if ("v" in cell) cells.set(`${r}:${c}`, cell.v); },
    type(r, c, v) { cells.set(`${r}:${c}`, v); return [VALUES, { cellValue: { [r]: { [c]: { v } } } }]; },
  };
}
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const make = (over = {}) => {
  const engine = fakeEngine(), onSave = vi.fn(async (item, key, value) => ({ ...item, [key]: value })), onAdd = vi.fn(async (v) => ({ id: "c", no: "J-3", ...v }));
  const marks = [];
  const sync = new SheetSync({ engine, columns: COLS, rows: ROWS, rowKey: (r) => r.id, onSave, onAdd, name: "t", store: memory(), wait: 0, onMarks: (m) => marks.push(m), ...over });
  return { engine, sync, onSave, onAdd, marks };
};
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });

describe("cell values", () => {
  it("typed values become the column's kind", () => {
    expect(coerce("1/12/2026", COLS[0])).toEqual({ value: "2026-12-01" });
    expect(coerce("630", COLS[1])).toEqual({ value: "06:30" });
    expect(coerce("kenny", COLS[2])).toEqual({ value: "d2" });
    expect(coerce("Bob", COLS[2]).error).toMatch(/one of the list/);
    expect(coerce("1,250.50", COLS[3])).toEqual({ value: 1250.5 });
    expect(show("d1", COLS[2])).toBe("Adrian");
  });
  it("Excel's date and time serials come back as the column's value", () => {
    expect(serialDate(46357)).toBe("2026-12-01");
    expect(serialTime(0.5625)).toBe("13:30");
    expect(fromCell(46357, COLS[0])).toEqual({ value: "2026-12-01" });
    expect(fromCell(60, COLS[3])).toEqual({ value: 60 });
  });
  it("the workbook: heads frozen, a row per item with labels, blank rows and own columns", () => {
    const d = workbook({ id: "t", name: "T", columns: COLS, rows: ROWS, rowKey: (r) => r.id, own: { b: { 0: { f: "=D3*2" } } } });
    const s = Object.values(d.sheets)[0];
    expect(s.cellData[0][2].v).toBe("Driver");
    expect(s.cellData[FIRST][2].v).toBe("Adrian");
    expect(s.cellData[2][COLS.length]).toEqual({ f: "=D3*2" });
    expect(s.rowCount).toBe(ROWS.length + FIRST + BLANK_ROWS);
    expect(s.freeze.ySplit).toBe(1);
  });
  it("a style-only change is not an edit", () => {
    expect(touched({ 1: { 2: { s: { bg: {} } }, 3: { v: 5 } }, 2: { 0: null } })).toEqual([[1, 3], [2, 0]]);
  });
});

describe("rows stay their items", () => {
  it("through sort, insert, delete and drag", () => {
    const k = new RowKeys(["a", "b", "c"]);
    k.reorder({ 1: 3, 2: 1, 3: 2 });
    expect(k.keys).toEqual(["c", "a", "b"]);
    k.insert({ startRow: 2, endRow: 2 });
    expect(k.keys).toEqual(["c", undefined, "a", "b"]);
    k.remove({ startRow: 2, endRow: 2 });
    k.move({ startRow: 1, endRow: 1 }, { startRow: 4, endRow: 4 });
    expect(k.keys).toEqual(["a", "b", "c"]);
    expect(k.rowOf("c")).toBe(3);
  });
  it("own cells are kept by item", () => {
    const store = memory();
    saveOwn("x", putOwn({}, "a", 1, { f: "=A1" }), store);
    expect(loadOwn("x", store)).toEqual({ a: { 1: { f: "=A1" } } });
    expect(putOwn(loadOwn("x", store), "a", 1, { v: "" })).toEqual({});
  });
});

describe("the sheet and the app stay the same", () => {
  it("a typed cell is saved to its item; an unchanged one is not", async () => {
    const { engine, sync, onSave } = make();
    sync.changed(...engine.type(1, 2, "Kenny"));
    sync.changed(...engine.type(2, 3, 80));
    await settle();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(ROWS[0], "driver", "d2");
  });
  it("after a sort the edit goes to the right item", async () => {
    const { engine, sync, onSave } = make();
    sync.changed("sheet.mutation.reorder-range", { range: { startRow: 1, endRow: 2, startColumn: 0, endColumn: 6 }, order: { 1: 2, 2: 1 } });
    sync.changed(...engine.type(1, 3, 99));
    await settle();
    expect(onSave).toHaveBeenCalledWith(ROWS[1], "amt", 99);
  });
  it("a refused cell is marked and listed; fixing it clears it", async () => {
    const { engine, sync, marks } = make({ onSave: vi.fn(async () => { throw new Error("Kenny is on leave"); }) });
    sync.changed(...engine.type(1, 2, "Kenny"));
    await settle();
    expect(marks.at(-1)).toEqual([{ row: 2, col: 2, head: "Driver", text: "Kenny is on leave", kind: "bad" }]);
    expect(engine.writes.at(-1)[2].s.bg).toBeTruthy();
    sync.changed(...engine.type(1, 2, "Adrian"));
    await settle();
    expect(marks.at(-1)).toEqual([]);
  });
  it("a read-only cell goes back to the item's value", async () => {
    const { engine, sync, onSave } = make();
    sync.changed(...engine.type(1, 4, "X"));
    await settle();
    expect(onSave).not.toHaveBeenCalled();
    expect(engine.cells.get("1:4")).toBe("J-1");
  });
  it("a formula's result is saved, and again when it recalculates", async () => {
    const { engine, sync, onSave } = make();
    engine.formulas.set("1:3", "=D3+10");
    sync.changed(...engine.type(1, 3, ""));                                     // still calculating: nothing saved yet
    await settle();
    expect(onSave).not.toHaveBeenCalled();
    engine.cells.set("1:3", 90);
    sync.calculated();
    await settle();
    expect(onSave).toHaveBeenLastCalledWith(ROWS[0], "amt", 90);
    engine.cells.set("1:3", 100);
    sync.calculated();
    await settle();
    expect(onSave).toHaveBeenLastCalledWith({ ...ROWS[0], amt: 90 }, "amt", 100);
  });
  it("a blank row becomes a new item; its number shows", async () => {
    const { engine, sync, onAdd } = make();
    sync.changed(...engine.type(3, 0, "2/12/2026"));
    sync.changed(...engine.type(3, 1, "1000"));
    await settle();
    expect(onAdd).toHaveBeenCalledWith({ date: "2026-12-02", time: "10:00" });
    expect(engine.cells.get("3:4")).toBe("J-3");
    expect(sync.keys.at(3)).toBe("c");
  });
  it("a row the service cannot add yet says what it needs", async () => {
    const { engine, sync, marks } = make({ onAdd: vi.fn(async () => { throw new Error("customer needed"); }) });
    sync.changed(...engine.type(3, 0, "2/12/2026"));
    await settle();
    expect(marks.at(-1)).toEqual([{ row: 4, head: "", text: "customer needed", kind: "needs" }]);
    expect(sync.keys.at(3)).toBeUndefined();
  });
  it("own columns are kept by item, not saved to it", async () => {
    const store = memory(), { engine, sync, onSave } = make({ store });
    sync.changed(...engine.type(2, COLS.length + 1, "call first"));
    await settle();
    expect(onSave).not.toHaveBeenCalled();
    expect(loadOwn("t", store)).toEqual({ b: { 1: { v: "call first" } } });
  });
});

describe("Sheet", () => {
  it("opens the engine with the rows and dropdown lists, and says all is saved", async () => {
    const openBook = vi.fn(() => ({ on: () => () => {}, dispose: vi.fn(), go: vi.fn() }));
    render(<Sheet columns={COLS} rows={ROWS} rowKey={(r) => r.id} onSave={vi.fn()} label="Jobs" load={async () => ({ openBook })} />);
    expect(await screen.findByText("All changes saved")).toBeTruthy();
    const [, data, opts] = openBook.mock.calls[0];
    expect(Object.values(data.sheets)[0].cellData[2][2].v).toBe("Kenny");
    expect(opts.lists).toEqual({ 2: ["Adrian", "Kenny"] });
  });
});
