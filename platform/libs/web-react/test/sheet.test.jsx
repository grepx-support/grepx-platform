/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Sheet: Excel's keys and clipboard inside the app - move, type to edit, save on leaving the cell, paste a block that
// edits rows and adds new ones, a value the service refuses stays marked.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { coerce, move, parseTSV, pastePlan, show, toTSV } from "../src/sheet/grid.js";
import { Sheet } from "../src/sheet/Sheet.jsx";

const COLS = [{ key: "date", head: "Date", type: "date" }, { key: "time", head: "Time", type: "time" }, { key: "driver", head: "Driver", type: "select", options: [{ value: "d1", label: "Adrian" }, { value: "d2", label: "Kenny" }] },
  { key: "amt", head: "Sales Amt", type: "money" }];

describe("sheet rules", () => {
  it("moves like Excel", () => {
    const b = { rows: 3, cols: 4 };
    expect(move({ row: 0, col: 3 }, "Tab", b)).toEqual({ row: 1, col: 0 });
    expect(move({ row: 1, col: 0 }, "Tab", b, true)).toEqual({ row: 0, col: 3 });
    expect(move({ row: 2, col: 1 }, "Enter", b)).toEqual({ row: 2, col: 1 });
  });
  it("reads and writes Excel's clipboard", () => {
    expect(parseTSV('a\tb\n"x\ty"\t"line1\nline2"\n')).toEqual([["a", "b"], ["x\ty", "line1\nline2"]]);
    expect(toTSV([["a", 'say "hi"'], ["b\tc", 1]])).toBe('a\t"say ""hi"""\n"b\tc"\t1');
  });
  it("turns typed values into the column's kind", () => {
    expect(coerce("1/12/2026", COLS[0])).toEqual({ value: "2026-12-01" });
    expect(coerce("630", COLS[1])).toEqual({ value: "06:30" });
    expect(coerce("kenny", COLS[2])).toEqual({ value: "d2" });
    expect(coerce("Bob", COLS[2]).error).toMatch(/one of the list/);
    expect(coerce("1,250.50", COLS[3])).toEqual({ value: 1250.5 });
    expect(show("d1", COLS[2])).toBe("Adrian");
  });
  it("plans a paste over rows and past them", () => {
    const p = pastePlan([["0930", "Adrian"], ["1000", "Kenny"], ["", ""]], { row: 1, col: 1 }, COLS, 2);
    expect(p.edits).toEqual([{ row: 1, key: "time", raw: "0930" }, { row: 1, key: "driver", raw: "Adrian" }]);
    expect(p.adds).toEqual([{ time: "1000", driver: "Kenny" }]);
  });
});

describe("Sheet", () => {
  const rows = [{ id: "j1", date: "2026-12-01", time: "06:30", driver: "d1", amt: 60 }];
  it("types into a cell and saves it on Enter", async () => {
    const onSave = vi.fn(async () => {});
    render(<Sheet columns={COLS} rows={rows} onSave={onSave} onAdd={vi.fn()} label="Jobs" />);
    const grid = screen.getByRole("grid", { name: "Jobs" });
    fireEvent.mouseDown(screen.getByText("06:30"));
    fireEvent.keyDown(grid, { key: "7" });
    const box = screen.getByLabelText("Time");
    fireEvent.change(box, { target: { value: "0715" } });
    await act(async () => { fireEvent.keyDown(box, { key: "Enter" }); });
    expect(onSave).toHaveBeenCalledWith(rows[0], "time", "07:15");
  });
  it("pastes a block: edits the row and adds the extra one; a refused cell is marked", async () => {
    const onSave = vi.fn(async () => { throw new Error("driver on leave"); });
    const onAdd = vi.fn(async () => {});
    render(<Sheet columns={COLS} rows={rows} onSave={onSave} onAdd={onAdd} label="Jobs" />);
    fireEvent.mouseDown(screen.getByText("Adrian"));
    await act(async () => { fireEvent.paste(screen.getByRole("grid"), { clipboardData: { getData: () => "Kenny\t80\nAdrian\t90" } }); });
    expect(onSave).toHaveBeenCalledWith(rows[0], "driver", "d2");
    expect(onAdd).toHaveBeenCalledWith({ driver: "d1", amt: 90 });
    expect(screen.getByText("Adrian").closest("td").title).toBe("driver on leave");
  });
  it("adds a row by typing on the blank last row", async () => {
    const onAdd = vi.fn(async () => {});
    render(<Sheet columns={COLS} rows={[]} onSave={vi.fn()} onAdd={onAdd} label="Jobs" />);
    const grid = screen.getByRole("grid");
    fireEvent.keyDown(grid, { key: "End" });
    fireEvent.keyDown(grid, { key: "6" });
    const box = screen.getByLabelText("Sales Amt");
    fireEvent.change(box, { target: { value: "60" } });
    await act(async () => { fireEvent.keyDown(box, { key: "Enter" }); });
    expect(onAdd).toHaveBeenCalledWith({ amt: 60 });
  });
});
