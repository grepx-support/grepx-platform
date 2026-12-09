/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// DataGrid (every product's lists worked like Excel): what rows show (search, filters, sort), values in and out, saving
// in order with undo, a pasted block past the end adding rows, totals and selection figures, own columns. The canvas
// engine is faked: the props it is given are checked and its edits sent as it would.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { distinct, filterText, viewOf } from "../src/grid/view.js";
import { display, parseEdit } from "../src/grid/cells.js";
import { compile, evaluator } from "../src/grid/formula.js";
import { arrange, moved } from "../src/grid/prefs.js";
import { rangeStats, totals } from "../src/grid/stats.js";
import { RowStore } from "../src/grid/store.js";
import { EditQueue } from "../src/grid/saver.js";
import { DataGrid } from "../src/grid/DataGrid.jsx";

const COLS = [{ key: "name", head: "Name" }, { key: "driver", head: "Driver", type: "select", options: [{ value: "d1", label: "Tiger" }, { value: "d2", label: "Ali" }] },
  { key: "amt", head: "Sales Amt", type: "money" }, { key: "day", head: "Date", type: "date" }];
const ROWS = [{ id: "a", name: "Airport run", driver: "d1", amt: 60, day: "2026-12-01" }, { id: "b", name: "Hotel", driver: "d2", amt: 120, day: "2026-12-03" },
  { id: "c", name: "airport late", driver: "", amt: "", day: "2026-12-02" }];

describe("grid view", () => {
  it("search, value / range / blank filters and sort (blanks last); drafts stay", () => {
    expect(viewOf(ROWS, COLS, { search: "airport" })).toEqual([0, 2]);
    expect(viewOf(ROWS, COLS, { search: "tiger airport" })).toEqual([0]);
    expect(viewOf(ROWS, COLS, { filters: { driver: { values: ["Ali"] } } })).toEqual([1]);
    expect(viewOf(ROWS, COLS, { filters: { amt: { min: 100 } } })).toEqual([1]);
    expect(viewOf(ROWS, COLS, { filters: { day: { min: "2026-12-02", max: "2026-12-03" } } })).toEqual([1, 2]);
    expect(viewOf(ROWS, COLS, { filters: { driver: { blank: true } } })).toEqual([2]);
    expect(viewOf(ROWS, COLS, { sort: { key: "amt", desc: true } })).toEqual([1, 0, 2]);
    expect(viewOf([...ROWS, { draft: "new-1" }], COLS, { filters: { driver: { values: ["Ali"] } } })).toEqual([1, 3]);
    expect(distinct(ROWS, COLS[1]).map((d) => d.label)).toEqual(["", "Ali", "Tiger"]);
    expect(filterText(COLS[1], { values: ["Tiger", "Ali"] })).toBe("Driver: Tiger, Ali");
  });
  it("values in and out: money, dates the way people write them, times, list labels", () => {
    expect(display(COLS[2], 1234.5)).toMatch(/1,234\.50/);
    expect(display(COLS[3], "2026-12-02")).toBe("Wed 02 Dec 2026");
    expect(parseEdit(COLS[3], "Wed 02 Dec 2026")).toEqual({ ok: true, value: "2026-12-02" });
    expect(parseEdit(COLS[3], "31/12/2026").value).toBe("2026-12-31");
    expect(parseEdit(COLS[3], "31/02/2026").ok).toBe(false);
    expect(parseEdit({ type: "time", head: "T" }, "9:5 pm").ok).toBe(false);
    expect(parseEdit({ type: "time", head: "T" }, "9:05 pm").value).toBe("21:05");
    expect(parseEdit(COLS[2], "$1,200.50").value).toBe(1200.5);
    expect(parseEdit(COLS[1], "ali").value).toBe("d2");
    expect(parseEdit(COLS[1], "Bob")).toEqual({ ok: false, why: '"Bob" is not in the Driver list' });
  });
  it("formulas by heading; an unknown heading is said", () => {
    expect(compile("=[Sales Amt]*2+[sales amt]", COLS).text).toBe("A1*2+A1");
    expect(() => compile("=[Nope]", COLS)).toThrow('No column called "Nope"');
    class Parser { constructor(o) { this.o = o; } parse(t) { return t === "A1*2" ? this.o.onCell({ col: 1 }) * 2 : 0; } }
    expect(evaluator("=[Sales Amt]*2", COLS, Parser)(ROWS[1])).toBe(240);
  });
  it("layout, totals and the selection's figures", () => {
    const p = { widths: { amt: 90 }, order: ["amt", "name"], hidden: ["day"], freeze: 1, own: [], notes: {} };
    expect(arrange(COLS, p).map((c) => [c.key, c.width])).toEqual([["amt", 90], ["name", 120], ["driver", 120]]);
    expect(moved(arrange(COLS, p), COLS, 0, 2)).toEqual(["name", "driver", "amt", "day"]);
    expect(totals(ROWS, [0, 1, 2], COLS)).toEqual({ amt: 180 });
    expect(rangeStats([1, "2", "", "x"])).toEqual({ count: 3, numbers: 2, sum: 3, avg: 1.5, min: 1, max: 2 });
  });
});

describe("saving", () => {
  it("one row's saves in order; a refusal keeps the text marked; undo goes back through the save", async () => {
    const store = new RowStore(ROWS, (r) => r.id);
    const seen = [];
    const onSave = vi.fn(async (row, key, value) => { seen.push(value); if (value === 999) throw new Error("Too much"); return { ...row, [key]: value }; });
    const q = new EditQueue({ store, onSave, onAdd: vi.fn() });
    q.edit("a", "amt", 70); q.edit("a", "amt", 80);
    await q.edit("a", "amt", 999);
    expect(seen).toEqual([70, 80, 999]);
    expect(q.markOf("a", "amt")).toMatchObject({ kind: "bad", text: "Too much" });
    expect(store.get("a").amt).toBe(999);
    await q.undo();
    expect(store.get("a").amt).toBe(80);
  });
  it("a new row waits for Save; one the service refuses stays a draft with why; later edits go to the item", async () => {
    const store = new RowStore([], (r) => r.id);
    const onAdd = vi.fn(async (v) => { if (!v.driver) throw new Error("Pick a driver"); return { id: "z", ...v }; });
    const onSave = vi.fn(async (row, key, value) => ({ ...row, [key]: value }));
    const q = new EditQueue({ store, onSave, onAdd });
    const id = store.addDraft();
    await q.edit(id, "name", "Run");
    expect(onAdd).not.toHaveBeenCalled();                                          // nothing new reaches the service before Save
    await q.saveDrafts();
    expect(q.markOf(id)).toMatchObject({ kind: "needs", text: "Pick a driver" });
    await q.edit(id, "driver", "d1");
    expect(onAdd).toHaveBeenCalledTimes(1);
    await q.saveDrafts();
    expect(store.get(id)).toEqual({ id: "z", name: "Run", driver: "d1" });
    expect(store.drafts()).toEqual([]);
    await q.edit(id, "amt", 5);
    expect(onSave).toHaveBeenCalledWith({ id: "z", name: "Run", driver: "d1", amt: 5 }, "amt", 5);
    expect(onAdd).toHaveBeenCalledTimes(2);
  });
  it("drafts are kept (a reload brings them back) and Discard drops them", async () => {
    let kept = [];
    const store = new RowStore([{ id: "a" }], (r) => r.id, { keep: (d) => { kept = d; } });
    const q = new EditQueue({ store, onSave: vi.fn(), onAdd: vi.fn() });
    const id = store.addDraft({ name: "Copy" });
    await q.edit(id, "amt", 7);
    expect(kept).toEqual([{ name: "Copy", amt: 7 }]);
    const again = new RowStore([{ id: "a" }], (r) => r.id, { kept });
    expect(again.drafts().map((d) => again.draftValues(d))).toEqual([{ name: "Copy", amt: 7 }]);
    q.discard();
    expect([store.rows.length, kept, q.past.length]).toEqual([1, [], 0]);
  });
});

const grid = {};
const engine = async () => ({ FormulaParser: class {}, cellOf: (col, value, o = {}) => ({ key: col.key, value, ...o }),
  GridView: (p) => { grid.p = p; return createElement("div"); } });

describe("read-only rows", () => {
  it("an information row is shown greyed and takes no typing", async () => {
    const grid = {};
    const onSave = vi.fn(async (row, key, value) => ({ ...row, [key]: value }));
    render(createElement(DataGrid, { columns: COLS, rows: [...ROWS, { id: "lv", name: "Tiger is on leave (1 - 3 Dec)", readOnly: true }], onSave, label: "Info rows",
      load: async () => ({ cellOf: (col, value, o = {}) => ({ value, ...o }), GridView: (p) => { grid.p = p; return null; }, FormulaParser: class {} }) }));
    await act(async () => {});
    expect(grid.p.cellAt(0, 3)).toMatchObject({ value: "Tiger is on leave (1 - 3 Dec)", readOnly: true });
    expect(grid.p.cellAt(0, 0).readOnly).toBe(false);
    await act(async () => { grid.p.onEdits([{ col: 0, row: 3, raw: "typed" }]); });
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("DataGrid", () => {
  it("shows rows, types into a cell, pastes a block that adds rows, and totals", async () => {
    const onSave = vi.fn(async (row, key, value) => ({ ...row, [key]: value }));
    const onAdd = vi.fn(async (v) => ({ id: `n${onAdd.mock.calls.length}`, ...v }));
    render(<DataGrid columns={COLS} rows={ROWS} rowKey={(r) => r.id} onSave={onSave} onAdd={onAdd} label="Test jobs" noun="jobs" load={engine} />);
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    expect(grid.p.count).toBe(3);
    expect(grid.p.cellAt(1, 0)).toMatchObject({ key: "driver", value: "d1", readOnly: false });
    expect(screen.getByText(/Σ Sales Amt/)).toBeTruthy();
    await act(async () => { grid.p.onEdits([{ col: 1, row: 1, raw: "Tiger" }]); await new Promise((r) => setTimeout(r, 10)); });
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }), "driver", "d1");
    await act(async () => { grid.p.onEdits([{ col: 2, row: 0, raw: "lots" }]); await new Promise((r) => setTimeout(r, 10)); });
    expect(screen.getByText(/"lots" is not a number/)).toBeTruthy();
    await act(async () => { grid.p.onPasteBlock([0, 2], [["late", "", "5"], ["New A", "Ali", "10"], ["New B", "Tiger", "20"]]); await new Promise((r) => setTimeout(r, 20)); });
    expect(onAdd).not.toHaveBeenCalled();
    expect(grid.p.cellAt(0, 3)).toMatchObject({ tone: "draft" });
    await act(async () => { fireEvent.click(screen.getByText("Save 2 new jobs")); await new Promise((r) => setTimeout(r, 20)); });
    expect(onAdd.mock.calls.map((c) => c[0])).toEqual([{ name: "New A", driver: "d2", amt: 10 }, { name: "New B", driver: "d1", amt: 20 }]);
    expect(grid.p.count).toBe(5);
    expect(screen.getByText("5")).toBeTruthy();
  });
});
