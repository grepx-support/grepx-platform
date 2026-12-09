/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The workbook page: export buttons, imports with their changes (old -> new, clashes, errors), approve or turn down.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const REC = { import_id: "imp-1", file: "edited.xlsx", by_name: "Dee", state: "waiting", approval_id: "a1",
  summary: { Jobs: { added: 1, changed: 1, deleted: 0, errors: 1, clashes: 1 } }, at: "2026-12-08T06:00:00+00:00",
  diffs: [{ sheet: "Jobs", added: [{ row: 9, label: "New run", values: {} }], deleted: [], ignored: ["My notes"], unchanged: 4,
    changed: [{ row: 2, id: "j1", label: "J-00050", clash: true, changes: [{ heading: "Passenger", from: "Ann", to: "Bo" }] }],
    errors: [{ row: 7, text: "Time: \"25:00\" is not a time" }] }] };
const calls = [];
vi.mock("../src/shell.js", () => ({
  api: vi.fn(async (path, opts) => { calls.push([path, opts?.body]);
    if (path === "/workbook") return { sheets: [{ name: "Jobs", read_only: false }, { name: "Invoices", read_only: true }], can_approve: true,
      exports: [{ name: "f.xlsx", at: REC.at, kind: "all", rows: 5, by_name: "Sam", size: 9000 }], imports: [REC] };
    if (path === "/workbook/imports/imp-1") return REC;
    return {}; }),
  toast: vi.fn(), state: { session: { token: "t" } },
}));
const { Workbook } = await import("../src/pages/Workbook.jsx");

describe("Workbook page", () => {
  it("lists sheets, copies and imports; an import shows each change and can be approved", async () => {
    render(<Workbook />);
    expect(await screen.findByText(/Invoices \(read only\)/)).toBeTruthy();
    expect(screen.getByText("Everything")).toBeTruthy();
    fireEvent.click(screen.getByText("edited.xlsx"));
    expect(await screen.findByText("Bo")).toBeTruthy();
    expect(screen.getByText(/changed in the app since/)).toBeTruthy();
    expect(screen.getByText(/is not a time/)).toBeTruthy();
    expect(screen.getByText(/My notes/)).toBeTruthy();
    fireEvent.click(screen.getByText("Approve and apply"));
    await waitFor(() => expect(calls.some(([p, b]) => p === "/approval-requests/a1/decide" && b.approve === true)).toBe(true));
  });
});
