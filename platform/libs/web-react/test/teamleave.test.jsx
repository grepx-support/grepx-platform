/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// My team's leave: a lead approves in one click, declines only with a note; nobody reporting shows the empty state.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const calls = [];
let data = { reports: 2, pending: [{ leave_id: "l1", employee_name: "Asha", type_name: "Casual", first: "2026-12-10", last: "2026-12-11", days: 2 }],
  away: [{ leave_id: "l2", employee_name: "Ben", type_name: "Sick", first: "2026-12-08", last: "2026-12-08", days: 1 }] };
vi.mock("../src/shell.js", () => ({
  api: vi.fn(async (path, opts) => { calls.push([opts?.method || "GET", path, opts?.body]); return path === "/leave/reports" ? data : {}; }),
  run: vi.fn(async (fn) => { await fn(); return true; }), state: { product: { areas: {} } }, can: () => true,
}));
const { TeamLeave } = await import("../src/pages/TeamLeave.jsx");

describe("team leave", () => {
  it("approves and declines", async () => {
    render(<TeamLeave />);
    expect(await screen.findByText("Asha · Casual")).toBeTruthy();
    expect(screen.getByText("Ben")).toBeTruthy();
    expect(screen.getByText("Decline").disabled).toBe(true);
    fireEvent.click(screen.getByText("Approve"));
    await waitFor(() => expect(calls).toContainEqual(["POST", "/leave/reports/l1/decide", { approve: true, note: "" }]));
  });
  it("nobody reports", async () => {
    data = { reports: 0, pending: [], away: [] };
    render(<TeamLeave />);
    expect(await screen.findByText("Nobody reports to you")).toBeTruthy();
  });
});
