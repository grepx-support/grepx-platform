/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// SidePanel: the company's admin chooses which widgets show beside a page, for everyone; each person can fold it away.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { layoutOf, movePick, picksOf, shownWidgets } from "../src/side/panel.js";

const W = [{ id: "today", title: "Today", render: () => "3 jobs today" }, { id: "free", title: "Unassigned", render: () => "2 to assign" },
  { id: "go", title: "Quick actions", render: () => "New job" }];
const calls = [];
let company = { order: ["go", "today"], off: ["free"] }, canSet = true;
const kept = new Map();
vi.mock("../src/shell.js", () => ({
  api: vi.fn(async (path, opts) => { calls.push([opts?.method || "GET", path, opts?.body]); return opts?.method === "PUT" ? { layout: opts.body } : opts?.method === "DELETE" ? { layout: null } : { layout: company, can_set: canSet }; }),
  run: vi.fn(async (fn) => fn()), store: { get: (k, d) => (kept.has(k) ? kept.get(k) : d), set: (k, v) => kept.set(k, v) }, state: { product: { areas: {} } }, can: () => true,
}));
const { SidePanel } = await import("../src/side/SidePanel.jsx");

describe("side panel rules", () => {
  it("shows the company's order without what it removed; picks back into a layout", () => {
    expect(shownWidgets(W, company).map((w) => w.id)).toEqual(["go", "today"]);
    expect(shownWidgets(W, null).map((w) => w.id)).toEqual(["today", "free", "go"]);
    const picks = picksOf(W, company);
    expect(picks.map((p) => [p.id, p.on])).toEqual([["go", true], ["today", true], ["free", false]]);
    expect(layoutOf(movePick(picks, 2, -1))).toEqual({ order: ["go", "free", "today"], off: ["free"], hidden: [], sizes: {} });
    expect(movePick(picks, 0, -1)).toBe(picks);
  });
});

describe("SidePanel", () => {
  it("the admin chooses for everyone; anyone folds it away", async () => {
    render(<SidePanel place="jobs-side" title="This month" widgets={W} />);
    expect(await screen.findByText("New job")).toBeTruthy();
    expect(screen.queryByText("2 to assign")).toBeNull();
    fireEvent.click(screen.getByText("Choose"));
    fireEvent.click(screen.getByLabelText("Unassigned"));
    fireEvent.click(screen.getByText("Save for everyone"));
    await waitFor(() => expect(calls.find((c) => c[0] === "PUT")?.[2]).toEqual({ order: ["go", "today", "free"], off: [], hidden: [], sizes: {} }));
    expect(await screen.findByText("2 to assign")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Fold the panel away"));
    expect(screen.queryByText("New job")).toBeNull();
    expect(kept.get("side_folded_jobs-side")).toBe(true);
  });

  it("staff see the company's choice without Choose", async () => {
    canSet = false; kept.clear();
    render(<SidePanel place="jobs-side" title="This month" widgets={W} />);
    expect(await screen.findByText("3 jobs today")).toBeTruthy();
    expect(screen.queryByText("Choose")).toBeNull();
  });
});
