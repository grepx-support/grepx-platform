/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The grid like Excel: right-click Copy / Cut / Paste / Edit / Add a row / Duplicate / Clear, "+ Row", and time cells
// that suggest the quarter hours as you type.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { asText, copyOf, toClear } from "../src/grid/clip.js";
import { slots, spoken, suggest } from "../src/grid/times.js";
import { valueOf } from "../src/grid/view.js";
import { DataGrid } from "../src/grid/DataGrid.jsx";
import { TimeInput } from "../src/grid/EditSelection.jsx";

const COLS = [{ key: "no", head: "Job", readOnly: true }, { key: "driver", head: "Driver", type: "select", options: [{ value: "d1", label: "Tiger" }, { value: "d2", label: "Ali" }] },
  { key: "time", head: "Time", type: "time" }, { key: "amt", head: "Sales", type: "money" }];
const ROWS = [{ id: "a", no: "J-1", driver: "d1", time: "08:00", amt: 1250 }, { id: "b", no: "J-2", driver: "d2", time: "14:00", amt: 20 },
  { id: "lv", no: "", readOnly: true }];

describe("copy, cut, duplicate", () => {
  it("cells as Excel takes them; a cut clears only what can change; a copy of a row", () => {
    expect(asText(ROWS.slice(0, 2), COLS, valueOf)).toBe("J-1\tTiger\t08:00\t1,250.00\nJ-2\tAli\t14:00\t20.00");
    expect(toClear(ROWS, COLS).map(({ row, col }) => `${row.id}.${col.key}`)).toEqual(["a.driver", "a.time", "a.amt", "b.driver", "b.time", "b.amt"]);
    expect(copyOf(ROWS[0], COLS, valueOf)).toEqual({ driver: "d1", time: "08:00", amt: 1250 });
  });
});

describe("times", () => {
  it("suggests as you type, shown in 24 hours with how it is said", () => {
    expect(slots().length).toBe(96);
    expect(suggest("930")).toEqual(["09:30"]);
    expect(suggest("9")[0]).toBe("09:00");
    expect(suggest("9")).toContain("21:45");                                  // 9 in the evening offered too
    expect(suggest("9p")[0]).toBe("21:00");
    expect(suggest("", "17:40").slice(0, 3)).toEqual(["17:15", "17:30", "17:45"]);
    expect(spoken("21:30")).toBe("9:30 pm");
    expect(spoken("00:15")).toBe("12:15 am");
  });

  it("in the edit panel: type 930 or pick", () => {
    const onChange = vi.fn();
    render(<TimeInput value="" label="Time Start" onChange={onChange} />);
    const box = screen.getByLabelText("Time Start");
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "7" } });
    expect(screen.getByText("19:00")).toBeTruthy();
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("07:00");
    fireEvent.change(box, { target: { value: "1745" } });
    fireEvent.blur(box);
    expect(onChange).toHaveBeenLastCalledWith("17:45");
  });
});

describe("the grid's menu", () => {
  it("right-click on the selection: copy, cut (one undo), duplicate, add a row", async () => {
    const grid = {}, wrote = [];
    Object.assign(navigator, { clipboard: { writeText: async (t) => { wrote.push(t); }, readText: async () => "Ali\t09:15" } });
    const onSave = vi.fn(async (row, key, value) => ({ ...row, [key]: value }));
    const onAdd = vi.fn(async (v) => ({ id: `n${onAdd.mock.calls.length}`, no: "J-9", ...v }));
    render(createElement(DataGrid, { columns: COLS, rows: ROWS, onSave, onAdd, label: "Menu grid", noun: "jobs",
      load: async () => ({ cellOf: (col, value, o = {}) => ({ value, ...o }), GridView: (p) => { grid.p = p; return null; }, FormulaParser: class {} }) }));
    await act(async () => {});
    expect(screen.getByText("+ Row")).toBeTruthy();
    await act(async () => { grid.p.onSelect({ ranges: [], rows: [0, 1], columns: [] }); });
    await act(async () => { grid.p.onContext(1, 0, 100, 100); });
    expect(screen.getByRole("menu")).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByText("Copy")); });
    expect(wrote[0]).toBe("J-1\tTiger\t08:00\t1,250.00\nJ-2\tAli\t14:00\t20.00");
    await act(async () => { grid.p.onContext(1, 0, 100, 100); });
    expect(screen.getByText("Edit 2 rows…")).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByText("Duplicate 2 rows")); });
    expect(onAdd).not.toHaveBeenCalled();                                             // copies wait for Save; the service gives the number
    await act(async () => { grid.p.onOpenRow(3); });                                  // a copy opens as a form (double-click its row number)
    expect(screen.getByRole("dialog")).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByText("Cancel")); });
    await act(async () => { fireEvent.click(screen.getByText("Save 2 new jobs")); });
    expect(onAdd.mock.calls.map(([v]) => v)).toEqual([{ driver: "d1", time: "08:00", amt: 1250 }, { driver: "d2", time: "14:00", amt: 20 }]);
    await act(async () => { grid.p.onSelect({ ranges: [{ x: 1, y: 0, width: 1, height: 1 }], rows: [], columns: [] }); });
    await act(async () => { grid.p.onContext(3, 1, 100, 100); });                   // outside the selection: that cell only
    await act(async () => { fireEvent.click(screen.getByText("Cut")); });
    expect(wrote[1]).toBe("20.00");
    expect(onSave.mock.calls.map(([r, k, v]) => [r.id, k, v])).toEqual([["b", "amt", ""]]);
    await act(async () => { grid.p.onContext(1, 0, 100, 100); });
    await act(async () => { fireEvent.click(screen.getByText("Paste")); });
    expect(onSave.mock.calls.slice(1).map(([r, k, v]) => [r.id, k, v])).toEqual([["a", "driver", "d2"], ["a", "time", "09:15"]]);
    await act(async () => { fireEvent.click(screen.getByText("+ Row")); });
    expect(grid.p.count).toBe(6);                                                    // 3 + 2 copies + 1 new
  });
});
