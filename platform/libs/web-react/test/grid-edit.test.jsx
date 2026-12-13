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
    expect(screen.getByRole("heading", { name: "J-2" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Sales Amt"), { target: { value: "130" } });
    await act(async () => { fireEvent.click(screen.getByText("Save")); });
    expect(onSave.mock.calls.map(([r, k, v]) => [r.id, k, v])).toEqual([["b", "amt", 130]]);
    await act(async () => { grid.p.onOpenRow(2); });                                   // the leave line: nothing to edit
    expect(screen.queryByText(/^Edit /, { selector: "h2" })).toBeNull();
    await act(async () => { grid.p.onSelect({ ranges: [{ x: 2, y: 3, width: 1, height: 1 }], rows: [], columns: [] }); });
    expect(screen.getByText("Edit row")).toBeTruthy();
    fireEvent.keyDown(container.firstChild, { key: "e", ctrlKey: true });
    expect(screen.getByRole("heading", { name: "J-3" })).toBeTruthy();
    expect(screen.getByLabelText("Driver").tagName).toBe("SELECT");
  });
});

describe("one row in full, and rows picked together", () => {
  const open = async (props = {}) => {
    const grid = {};
    const onSave = vi.fn(async (row, key, value) => ({ ...row, [key]: value }));
    const out = render(createElement(DataGrid, { columns: COLS, rows: ROWS, onSave, label: `Full ${Math.random()}`, noun: "jobs", describe: (r) => r.no, ...props,
      load: async () => ({ cellOf: (col, value, o = {}) => ({ value, ...o }), GridView: (p) => { grid.p = p; return null; }, FormulaParser: class {} }) }));
    await act(async () => {});
    return { grid, onSave, ...out };
  };

  it("a row's form: a header, the id to copy, what is missing, the details highlighted, then the fields to change", async () => {
    const cols = COLS.map((c) => ({ ...c, group: c.key === "amt" ? "Money" : c.key === "no" ? undefined : "Booking" })).map((c) => (c.key === "no" ? { ...c, inForm: false } : c));
    const about = vi.fn(async (r) => [{ label: "Passenger", value: "Mr Lee", group: "Trip" }, { label: "Job ID", value: `id-${r.id}`, key: true },
      { label: "Still needed", value: "pickup", role: "alert" }, { label: "Empty", value: "", group: "Trip" }, { label: "Trace ID", value: "7a96", more: true }]);
    const heading = (r) => ({ title: r.no, subtitle: "Thu 3 Dec 2026", status: { label: "Pending", color: "#f59e0b" }, order: ["Money", "Booking"] });
    const { grid } = await open({ columns: cols, about, heading });
    await act(async () => { grid.p.onOpenRow(1); });
    expect(about).toHaveBeenCalledWith(ROWS[1]);
    expect(screen.getByRole("heading", { name: /J-2/ }).textContent).toBe("J-2Pending");
    expect(screen.getByText("Thu 3 Dec 2026")).toBeTruthy();
    expect(screen.getByText("id-b").tagName).toBe("CODE");
    expect(screen.getByRole("note").textContent).toBe("Still needed: pickup");
    expect([...document.querySelectorAll(".gx-form-details span")].map((h) => h.textContent)).toEqual(["Passenger"]);
    expect([...document.querySelectorAll(".gx-form-field .gx-form-label")].map((h) => h.textContent)).toEqual(["Sales Amt", "Driver", "Date"]);   // in the groups' order
    expect(screen.queryByText("Empty")).toBeNull();
    expect(screen.getByRole("region", { name: "Other fields" }).textContent).toBe("Other fieldsTrace ID7a96");   // every other field, after the ones to change
    expect(screen.queryByLabelText("Job")).toBeNull();                                      // inForm: false - it is the title
    expect(screen.getByLabelText("Driver").tagName).toBe("SELECT");
    expect(screen.getByText("Save").disabled).toBe(true);                                  // nothing changed yet
    fireEvent.change(screen.getByLabelText("Sales Amt"), { target: { value: "125" } });
    expect(screen.getByText("1 change")).toBeTruthy();
    expect(screen.getByText("Sales Amt").closest("label").className).toContain("changed");
  });

  it("a row's form does not move while its details load: the fields first and kept, the details in their own column", async () => {
    let arrive;
    const about = vi.fn(() => new Promise((ok) => { arrive = ok; }));
    const { grid } = await open({ about });
    await act(async () => { grid.p.onOpenRow(0); });
    const body = document.querySelector(".gx-form-body");
    const fields = document.querySelector(".gx-form-fields"), driver = screen.getByLabelText("Driver");
    expect(body.firstElementChild).toBe(fields);                                            // the fields come first, drawn at once
    expect(document.querySelector(".gx-form-aside").getAttribute("aria-busy")).toBe("true");
    expect(document.querySelectorAll(".gx-form-wait-item").length).toBeGreaterThan(0);      // grey lines hold the details' place
    expect(document.querySelector(".gx-form-keys .gx-form-wait-key")).toBeTruthy();         // and the id's line in the header
    expect(screen.getByRole("status").textContent).toBe("Loading the details…");
    await act(async () => { arrive([{ label: "Job ID", value: "id-a", key: true }, { label: "Still needed", value: "a driver", role: "alert" },
      { label: "Passenger", value: "Mr Lee" }]); });
    expect(screen.getByLabelText("Driver")).toBe(driver);                                  // the same field, where it was
    expect(body.firstElementChild).toBe(fields);
    expect(document.querySelector(".gx-form-aside").contains(screen.getByRole("note"))).toBe(true);   // what is missing: beside, not above
    expect(document.querySelector(".gx-form-keys").textContent).toContain("id-a");
    expect(document.querySelectorAll(".gx-form-wait-item").length).toBe(0);
    expect(document.querySelector(".gx-form-aside").getAttribute("aria-busy")).toBe("false");
  });

  it("rows picked by their numbers get a bar: Edit them all and the page's own actions, also on the right-click menu", async () => {
    const cancel = vi.fn(), openOne = vi.fn();
    const rowActions = [{ label: (rows) => `Cancel ${rows.length}`, danger: true, run: cancel }, { label: "Open", single: true, run: openOne },
      { label: "Bill", off: (rows) => (rows.some((r) => !r.amt) ? "Needs a price" : ""), run: vi.fn() }];
    const { grid } = await open({ rowActions });
    await act(async () => { grid.p.onSelect({ ranges: [], rows: [0, 1, 2], columns: [] }); });
    expect(screen.getByRole("toolbar").getAttribute("aria-label")).toBe("3 jobs selected");
    expect(screen.queryByText("Open")).toBeNull();                                          // single: not for many
    fireEvent.click(screen.getByText("Cancel 2"));                                          // the leave line is not a job to act on
    expect(cancel.mock.calls[0][0].map((r) => r.id)).toEqual(["a", "b"]);
    expect(screen.getByText("Bill").disabled).toBe(false);
    fireEvent.click(screen.getByText("Edit 3 jobs…"));
    expect(screen.getByText("Edit 2 jobs × 3 columns")).toBeTruthy();
    fireEvent.click(screen.getByText("Cancel"));
    await act(async () => { grid.p.onSelect({ ranges: [{ x: 1, y: 3, width: 1, height: 1 }], rows: [], columns: [] }); });
    expect(screen.queryByRole("toolbar")).toBeNull();                                       // one cell: no bar
    await act(async () => { grid.p.onContext(1, 3, 10, 10); });
    expect(screen.getByRole("menuitem", { name: "Bill" }).disabled).toBe(true);
    fireEvent.click(screen.getByRole("menuitem", { name: "Open" }));
    expect(openOne.mock.calls[0][0].map((r) => r.id)).toEqual(["c"]);
    await act(async () => { grid.p.onOpenRow(0); });
    expect(screen.getByRole("button", { name: "Open" })).toBeTruthy();                    // a single-row action at the foot of its form
    expect(document.querySelector(".gx-form-details").textContent).toBe("JobJ-1");           // a read-only column: a detail, not a box
  });
});

