/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Edit selection: what a selection covers (blocks, whole rows, whole columns), what can be edited, a column set at
// once, changes checked like typing, put back in one undo step - and the panel from the grid's toolbar.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { changesOf, draftOf, editable, isBlock, pasteInto, positions, setColumn, tsv } from "../src/grid/selection.js";
import { RowStore } from "../src/grid/store.js";
import { EditQueue } from "../src/grid/saver.js";
import { valueOf } from "../src/grid/view.js";
import { DataGrid } from "../src/grid/DataGrid.jsx";

const COLS = [{ key: "no", head: "Job", readOnly: true }, { key: "driver", head: "Driver", type: "select", options: [{ value: "d1", label: "Tiger" }, { value: "d2", label: "Ali" }] },
  { key: "amt", head: "Sales Amt", type: "money" }, { key: "day", head: "Date", type: "date" }];
const ROWS = [{ id: "a", no: "J-1", driver: "d1", amt: 60, day: "2026-12-01" }, { id: "b", no: "J-2", driver: "d2", amt: 120, day: "2026-12-03" },
  { id: "lv", no: "", driver: "", readOnly: true }, { id: "c", no: "J-3", driver: "", amt: "", day: "2026-12-02" }];

describe("selection", () => {
  it("covers blocks, whole rows and whole columns", () => {
    expect(positions({ ranges: [{ x: 1, y: 0, width: 2, height: 2 }, { x: 3, y: 3, width: 1, height: 1 }] }, { count: 4, width: 4 }))
      .toEqual({ rows: [0, 1, 3], cols: [1, 2, 3] });
    expect(positions({ rows: [2, 0] }, { count: 4, width: 4 })).toEqual({ rows: [0, 2], cols: [0, 1, 2, 3] });
    expect(positions({ columns: [1] }, { count: 3, width: 4 })).toEqual({ rows: [0, 1, 2], cols: [1] });
    expect(positions({ ranges: [{ x: 0, y: 2, width: 9, height: 9 }] }, { count: 4, width: 4 }).rows).toEqual([2, 3]);
  });

  it("offers only editable rows and columns, sets a column, checks changes like typing", () => {
    const sel = editable({ rows: [0, 1, 2, 3], cols: [0, 1, 2] }, { rowAt: (i) => ROWS[i], shown: COLS });
    expect(sel.items.map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(sel.cols.map((c) => c.key)).toEqual(["driver", "amt"]);
    expect([sel.skippedRows, sel.skippedCols]).toEqual([1, 1]);
    let d = draftOf(sel.items, sel.cols, valueOf);
    expect(changesOf(sel.items, sel.cols, d, valueOf)).toEqual({ changes: [], errors: [] });
    d = setColumn(d, sel.items, sel.cols[0], "d2");
    d["2|amt"] = "1,250.50";
    d["0|amt"] = "lots";
    const out = changesOf(sel.items, sel.cols, d, valueOf);
    expect(out.errors).toEqual([{ i: 0, key: "amt", why: '"lots" is not a number' }]);
    expect(out.changes.map((c) => [c.row.id, c.key, c.value])).toEqual([["a", "driver", "d2"], ["c", "driver", "d2"], ["c", "amt", 1250.5]]);
  });

  it("puts many cells back as one undo step", async () => {
    const store = new RowStore(ROWS.map((r) => ({ ...r })), (r) => r.id);
    const onSave = vi.fn(async (row, key, value) => ({ ...row, [key]: value }));
    const q = new EditQueue({ store, onSave });
    expect(q.editMany([{ rowKey: "a", key: "amt", value: 70 }, { rowKey: "b", key: "amt", value: 120 }, { rowKey: "c", key: "driver", value: "d1" }])).toBe(2);
    await Promise.all([...q.chains.values()]);
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(q.past).toHaveLength(1);
    q.undo();
    await Promise.all([...q.chains.values()]);
    expect([store.get("a").amt, store.get("c").driver]).toEqual([60, ""]);
    q.redo();
    expect([store.get("a").amt, store.get("c").driver]).toEqual([70, "d1"]);
  });
});

describe("Edit selection panel", () => {
  it("opens from the toolbar for the selection, sets a column for all, puts back", async () => {
    const grid = {};
    const onSave = vi.fn(async (row, key, value) => ({ ...row, [key]: value }));
    render(createElement(DataGrid, { columns: COLS, rows: ROWS, onSave, label: "Edit jobs", noun: "jobs", describe: (r) => r.no,
      side: createElement("aside", null, "Today: 3 jobs"),
      load: async () => ({ cellOf: (col, value, o = {}) => ({ value, ...o }), GridView: (p) => { grid.p = p; return null; }, FormulaParser: class {} }) }));
    await act(async () => {});
    expect(screen.getByText("Today: 3 jobs")).toBeTruthy();
    const button = screen.getByText(/^Edit selection/);
    expect(button.disabled).toBe(true);
    await act(async () => { grid.p.onSelect({ ranges: [{ x: 0, y: 0, width: 3, height: 4 }], rows: [], columns: [] }); });
    expect(button.textContent).toBe("Edit selection (4 × 3)");
    fireEvent.click(button);
    expect(screen.getByText("Edit 3 jobs × 2 columns")).toBeTruthy();
    expect(screen.getByText(/1 rows, 1 columns/)).toBeTruthy();                       // the leave line and Job no. left out
    fireEvent.change(screen.getByLabelText("Set every Driver"), { target: { value: "d2" } });
    fireEvent.click(screen.getAllByText("All")[0]);
    fireEvent.change(screen.getByLabelText("Sales Amt, J-3"), { target: { value: "99" } });
    expect(screen.getByText(/3 changes/)).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByText("Put back")); });
    expect(screen.queryByText("Edit 3 jobs × 2 columns")).toBeNull();
    expect(onSave.mock.calls.map(([row, k, v]) => [row.id, k, v])).toEqual([["a", "driver", "d2"], ["c", "driver", "d2"], ["c", "amt", 99]]);
    expect(screen.getByText("Undo").disabled).toBe(false);
  });
});

describe("grid colours from the theme", () => {
  it("tints the theme's own blue for the selection", async () => {
    const { tint } = await import("../src/grid/tint.js");
    expect(tint("#1a73e8", 0.1)).toBe("rgba(26, 115, 232, 0.1)");
    expect(tint("#fff", 0.5)).toBe("rgba(255, 255, 255, 0.5)");
    expect(tint("var(--x)", 0.5)).toBe("var(--x)");
  });
});

describe("one row, and pasting from Excel", () => {
  it("pastes a block right and down; a list's label becomes its value", () => {
    const sel = editable({ rows: [0, 1, 3], cols: [1, 2, 3] }, { rowAt: (i) => ROWS[i], shown: COLS });
    expect(tsv("Ali\t10\r\nTiger\t20\n")).toEqual([["Ali", "10"], ["Tiger", "20"]]);
    expect([isBlock("a\tb"), isBlock("one\n"), isBlock("plain")]).toEqual([true, false, false]);
    const d = pasteInto(draftOf(sel.items, sel.cols, valueOf), sel.items, sel.cols, 1, 0, "Tiger\t55\tx\nAli\tlots\nTiger\t1\n");
    expect([d["1|driver"], d["1|amt"], d["2|driver"], d["2|amt"]]).toEqual(["d1", 55, "d2", "lots"]);   // past the panel: left out
    expect(changesOf(sel.items, sel.cols, d, valueOf).errors.map((e) => [e.i, e.key])).toEqual([[1, "day"], [2, "amt"]]);   // "x" is no date, "lots" no number
  });

  it("a double-clicked row number, Ctrl+E or Edit row on one cell opens the whole row as a form", async () => {
    const grid = {};
    const onSave = vi.fn(async (row, key, value) => ({ ...row, [key]: value }));
    const { container } = render(createElement(DataGrid, { columns: COLS, rows: ROWS, onSave, label: "One row", noun: "jobs", describe: (r) => r.no,
      load: async () => ({ cellOf: (col, value, o = {}) => ({ value, ...o }), GridView: (p) => { grid.p = p; return null; }, FormulaParser: class {} }) }));
    await act(async () => {});
    await act(async () => { grid.p.onOpenRow(1); });
    expect(screen.getByText("Edit J-2")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Sales Amt"), { target: { value: "130" } });
    await act(async () => { fireEvent.click(screen.getByText("Put back")); });
    expect(onSave.mock.calls.map(([r, k, v]) => [r.id, k, v])).toEqual([["b", "amt", 130]]);
    await act(async () => { grid.p.onOpenRow(2); });                                   // the leave line: nothing to edit
    expect(screen.queryByText(/^Edit /, { selector: "h2" })).toBeNull();
    await act(async () => { grid.p.onSelect({ ranges: [{ x: 2, y: 3, width: 1, height: 1 }], rows: [], columns: [] }); });
    expect(screen.getByText("Edit row")).toBeTruthy();
    fireEvent.keyDown(container.firstChild, { key: "e", ctrlKey: true });
    expect(screen.getByText("Edit J-3")).toBeTruthy();
    expect(screen.getByLabelText("Driver").tagName).toBe("SELECT");
  });
});
