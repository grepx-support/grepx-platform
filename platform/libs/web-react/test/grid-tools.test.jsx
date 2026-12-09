/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A busy day in the grid: quick chips with counts, group by with heading lines that fold, row tints, compact rows,
// saved views (mine and for everyone), the page's own buttons.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { counts, passes, quickText, toggle } from "../src/grid/quick.js";
import { grouped, isHead } from "../src/grid/groups.js";
import { snapshot, withView, without } from "../src/grid/views.js";
import { valueOf } from "../src/grid/view.js";
import { DataGrid } from "../src/grid/DataGrid.jsx";

const COLS = [{ key: "day", head: "Date", type: "date" }, { key: "driver", head: "Driver", type: "select", options: [{ value: "d1", label: "Tiger" }, { value: "d2", label: "Ali" }] },
  { key: "time", head: "Time", type: "time" }, { key: "amt", head: "Sales", type: "money" }];
const ROWS = [{ id: "a", day: "2026-12-07", driver: "d1", time: "08:00", amt: 10 }, { id: "b", day: "2026-12-07", driver: "", time: "14:00", amt: 20 },
  { id: "c", day: "2026-12-08", driver: "d2", time: "09:00", amt: 30 }, { id: "d", day: "2026-12-08", driver: "", time: "20:00", amt: 40 }];
const QUICK = [
  { id: "day", label: "Day", one: true, items: [{ id: "7", label: "Mon 07", test: (r) => r.day === "2026-12-07" }, { id: "8", label: "Tue 08", test: (r) => r.day === "2026-12-08" }] },
  { id: "need", label: "Needs", items: [{ id: "drv", label: "A driver", tone: "warn", test: (r) => !r.driver }] },
  { id: "when", label: "Time", items: [{ id: "am", label: "Morning", test: (r) => r.time < "12:00" }, { id: "pm", label: "Afternoon", test: (r) => r.time >= "12:00" && r.time < "18:00" }] },
];

describe("quick chips", () => {
  it("narrow across groups, add up inside one, count what each would show", () => {
    const on = { day: ["8"] };
    expect(ROWS.filter((r) => passes(r, QUICK, on)).map((r) => r.id)).toEqual(["c", "d"]);
    const n = counts(ROWS, [0, 1, 2, 3], QUICK, on);
    expect(n.day).toEqual({ 7: 2, 8: 2 });                    // the day chips ignore the day chosen
    expect(n.need.drv).toBe(1);                                // only Tue 08's rows
    expect(n.when).toEqual({ am: 1, pm: 0 });
    expect(ROWS.filter((r) => passes(r, QUICK, { when: ["am", "pm"] })).map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(toggle(on, QUICK[0], "7")).toEqual({ day: ["7"] });   // one at a time
    expect(toggle({ day: ["7"] }, QUICK[0], "7")).toEqual({});
    expect(toggle({ when: ["am"] }, QUICK[2], "pm")).toEqual({ when: ["am", "pm"] });
    expect(quickText(QUICK, { day: ["7"], need: ["drv"] })).toBe("Mon 07, A driver");
  });
});

describe("group by", () => {
  it("puts a heading line per value, in the rows' order; a folded heading hides its rows", () => {
    const g = grouped(ROWS, [0, 1, 2, 3], COLS[1], valueOf, new Set(), (rs) => `${rs.length} here`);
    expect(g.map((l) => (isHead(l) ? `[${l.label} ${l.count} ${l.note}]` : ROWS[l].id))).toEqual(["[Tiger 1 1 here]", "a", "[(no Driver) 2 2 here]", "b", "d", "[Ali 1 1 here]", "c"]);
    const f = grouped(ROWS, [0, 1, 2, 3], COLS[0], valueOf, new Set(["2026-12-07"]));
    expect(f.map((l) => (isHead(l) ? `[${l.folded ? "+" : "-"}${l.count}]` : ROWS[l].id))).toEqual(["[+2]", "[-2]", "c", "d"]);
    expect(grouped(ROWS, [2, 0], null, valueOf)).toEqual([2, 0]);
  });
});

describe("views", () => {
  it("keep the way of looking under a name", () => {
    const s = snapshot({ search: "x", filters: {}, sort: null, quick: { day: ["7"] }, groupBy: "driver", hidden: [], order: [], dense: true, other: 1 });
    expect(Object.keys(s)).toEqual(["search", "filters", "sort", "quick", "groupBy", "hidden", "order", "dense"]);
    let list = withView([], " Morning  run ", s);
    list = withView(list, "morning RUN", { ...s, search: "y" });
    expect(list).toEqual([{ name: "morning RUN", state: { ...s, search: "y" } }]);
    expect(withView(list, "   ", s)).toBe(list);
    expect(without(list, "morning RUN")).toEqual([]);
  });
});

describe("DataGrid on a busy day", () => {
  it("chips, group headings that fold, tints, views and the page's buttons", async () => {
    const grid = {}, ran = vi.fn(), save = vi.fn();
    const onSave = vi.fn(async (row, key, value) => ({ ...row, [key]: value }));
    render(createElement(DataGrid, { columns: COLS, rows: ROWS, onSave, label: "Busy day", noun: "jobs", quick: QUICK, initialQuick: { day: ["8"] },
      groupable: ["driver", "day"], rowTone: (r) => (r.driver ? "" : "warn"), shared: { list: [{ name: "Unassigned", state: { quick: { need: ["drv"] } } }], canSet: true, save },
      actions: [{ label: "Now", run: (g) => { ran(g.shown().map((r) => r.id)); g.goTo("d"); } }],
      load: async () => ({ cellOf: (col, value, o = {}) => ({ value, ...o }), GridView: (p) => { grid.p = p; return null; }, FormulaParser: class {} }) }));
    await act(async () => {});
    expect(grid.p.count).toBe(2);                                                   // Tue 08 chosen at start
    expect(screen.getByText("Mon 07").closest("button").textContent).toBe("Mon 072");
    expect(grid.p.cellAt(0, 1)).toMatchObject({ value: "2026-12-08", tone: "warn" });  // no driver: tinted
    fireEvent.click(screen.getByText("All"));
    expect(grid.p.count).toBe(4);
    fireEvent.change(screen.getByLabelText("Group rows by"), { target: { value: "day" } });
    expect(grid.p.count).toBe(6);
    expect(grid.p.cellAt(0, 0)).toMatchObject({ head: true, value: "▾ Mon 07 Dec 2026 · 2 jobs" });
    expect(grid.p.cellAt(1, 0).value).toBe("");
    await act(async () => { grid.p.onEdits([{ col: 0, row: 0, raw: "2026-12-09" }]); });   // typing on a heading: nothing
    expect(onSave).not.toHaveBeenCalled();
    await act(async () => { grid.p.onCellClick(0, 0); });
    expect(grid.p.count).toBe(4);
    expect(grid.p.cellAt(0, 0).value).toBe("▸ Mon 07 Dec 2026 · 2 jobs");
    await act(async () => { grid.p.onEdits([{ col: 1, row: 2, raw: "Tiger" }]); });          // under a heading: the right row
    expect(onSave.mock.calls[0][0].id).toBe("c");
    fireEvent.click(screen.getByText("Now"));
    expect(ran).toHaveBeenCalledWith(["c", "d"]);
    fireEvent.click(screen.getByRole("button", { name: /^Views/ }));
    fireEvent.click(screen.getByText("Unassigned"));
    expect(grid.p.count).toBe(2);
    expect(screen.getByText("Views: Unassigned")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Views/ }));
    fireEvent.change(screen.getByPlaceholderText(/Unassigned tomorrow/), { target: { value: "Mine" } });
    fireEvent.click(screen.getByText("Save view"));
    expect(JSON.parse(localStorage.getItem("grepx.grid.busy-day")).views[0].name).toBe("Mine");
    fireEvent.click(screen.getByRole("button", { name: /^Views/ }));
    fireEvent.change(screen.getByPlaceholderText(/Unassigned tomorrow/), { target: { value: "Team" } });
    fireEvent.click(screen.getByLabelText("For everyone"));
    fireEvent.click(screen.getByText("Save view"));
    expect(save.mock.calls[0][0].map((v) => v.name)).toEqual(["Unassigned", "Team"]);
  });
});
