/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Attendance: month rules, the team grid, my month, and a day's correction (direct for a manager, asked otherwise).
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { fixBody, hours, shift, weekend } from "../src/pages/attendance.js";

const calls = [];
vi.mock("../src/shell.js", () => ({
  api: vi.fn(async (path, opts) => {
    calls.push([opts?.method || "GET", path, opts?.body]);
    if (path.startsWith("/attendance/my?")) return { month: "2026-11", days: ["2026-11-01", "2026-11-02"], mine: { "2026-11-02": { s: "late", m: 450 } },
      totals: { present: 1, late: 1, leave: 0, absent: 0, open: 0, hours: 7.5 } };
    if (path.startsWith("/attendance?")) return { month: "2026-11", days: ["2026-11-01", "2026-11-02"], people: [{ id: "e1", name: "Asha", department: "Tech",
      days: { "2026-11-02": { s: "absent", m: 0 } }, totals: { present: 0, late: 0, leave: 0, absent: 1, open: 0, hours: 0 } }] };
    return {};
  }),
  run: vi.fn(async (fn) => { await fn(); return true; }), state: { product: { areas: {} } }, can: () => true, openDrawer: () => ({ close() {} }),
}));

const { Attendance } = await import("../src/pages/Attendance.jsx");
const { MyAttendance } = await import("../src/pages/MyAttendance.jsx");
const { FixDay } = await import("../src/pages/FixDay.jsx");

describe("attendance rules", () => {
  it("months, hours, weekends, the fix body", () => {
    expect([shift("2026-01", -1), shift("2026-12", 1)]).toEqual(["2025-12", "2027-01"]);
    expect([hours(450), hours(60), hours(0)]).toEqual(["7h 30m", "1h", ""]);
    expect([weekend("2026-12-05"), weekend("2026-12-07")]).toEqual([true, false]);
    expect(fixBody({ date: "2026-11-02", clock_in: "9:00", clock_out: "18:00", reason: "x" })).toBe(null);
    expect(fixBody({ date: "2026-11-02", clock_in: "09:00", clock_out: "18:00", reason: " forgot " })).toEqual({ date: "2026-11-02", clock_in: "09:00", clock_out: "18:00", reason: "forgot" });
  });
});

describe("attendance pages", () => {
  it("team grid shows each day's state", async () => {
    render(<Attendance />);
    expect(await screen.findByLabelText("Asha 2026-11-02 Absent")).toBeTruthy();
    expect(screen.getByText("Absent from shift")).toBeTruthy();
  });

  it("my month", async () => {
    render(<MyAttendance />);
    expect(await screen.findByLabelText("2026-11-02 Late")).toBeTruthy();
    expect(screen.getByText("7h 30m")).toBeTruthy();
  });

  it("a manager corrects directly, a person asks", async () => {
    const { unmount } = render(<FixDay date="2026-11-02" employee_id="e1" name="Asha" />);
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "card reader down" } });
    fireEvent.click(screen.getByText("Correct"));
    await waitFor(() => expect(calls).toContainEqual(["POST", "/attendance/fix", { date: "2026-11-02", clock_in: "09:00", clock_out: "18:00", reason: "card reader down", employee_id: "e1" }]));
    unmount();
    render(<FixDay date="2026-11-03" />);
    fireEvent.change(screen.getByLabelText("Out"), { target: { value: "17:30" } });
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "forgot" } });
    fireEvent.click(screen.getByText("Ask to correct"));
    await waitFor(() => expect(calls).toContainEqual(["POST", "/attendance/my/fix", { date: "2026-11-03", clock_in: "09:00", clock_out: "17:30", reason: "forgot" }]));
  });
});
