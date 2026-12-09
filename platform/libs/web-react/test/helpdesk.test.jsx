/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Helpdesk: the rules, asking HR, the desk's board and filters, a ticket's thread and actions.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { askBody, filtered } from "../src/pages/helpdesk.js";

const calls = [];
const T1 = { id: "t1", subject: "Payslip wrong", kind: "pay", kind_label: "Pay and payslips", state: "todo", urgent: true, late: true, due_at: "2026-12-06T10:00",
  by: "u1", by_name: "Asha", owner: "", owner_name: "", at: "2026-12-04T10:00", thread: [{ by: "u1", at: "2026-12-04T10:00", text: "November net is short" }] };
vi.mock("../src/shell.js", () => ({
  api: vi.fn(async (path, opts) => {
    calls.push([opts?.method || "GET", path, opts?.body]);
    if (path === "/helpdesk/kinds") return [{ id: "pay", label: "Pay and payslips", hours: 48 }];
    if (path === "/helpdesk/my" && !opts) return [T1];
    if (path === "/helpdesk") return { kinds: [{ id: "pay", label: "Pay and payslips" }], tickets: [T1, { ...T1, id: "t2", subject: "Leave balance", kind: "leave", late: false, owner: "me" }],
      counts: { open: 2, late: 1, unowned: 1, done: 0 } };
    return {};
  }),
  run: vi.fn(async (fn) => { await fn(); return true; }), state: { me: { user_id: "me" }, product: { areas: {} } }, can: () => true,
  openDrawer: () => ({ close() {} }),
}));

const { MyHelp } = await import("../src/pages/MyHelp.jsx");
const { Helpdesk } = await import("../src/pages/Helpdesk.jsx");
const { Ticket } = await import("../src/pages/Ticket.jsx");

describe("helpdesk rules", () => {
  it("ask body and filters", () => {
    expect(askBody({ kind: "", subject: "a", text: "b" })).toBe(null);
    expect(askBody({ kind: "pay", subject: " a ", text: " b ", urgent: 1 })).toEqual({ kind: "pay", subject: "a", text: "b", urgent: true });
    const ts = [{ late: true, owner: "", state: "todo", kind: "pay" }, { late: false, owner: "me", state: "done", kind: "leave" }];
    expect(filtered(ts, "late", "me").length).toBe(1);
    expect(filtered(ts, "mine", "me")[0].kind).toBe("leave");
    expect(filtered(ts, "unowned", "me").length).toBe(1);
    expect(filtered(ts, "leave", "me").length).toBe(1);
    expect(filtered(ts, "", "me").length).toBe(2);
  });
});

describe("helpdesk pages", () => {
  it("asks HR", async () => {
    render(<MyHelp />);
    expect(await screen.findByText("Payslip wrong")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Pay and payslips" }));
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Form 16" } });
    fireEvent.change(screen.getByLabelText("Details"), { target: { value: "Need it for taxes" } });
    fireEvent.click(screen.getByText("Send"));
    await waitFor(() => expect(calls).toContainEqual(["POST", "/helpdesk/my", { kind: "pay", subject: "Form 16", text: "Need it for taxes", urgent: false }]));
  });

  it("desk: counts, filter to mine", async () => {
    render(<Helpdesk />);
    expect(await screen.findByText("Leave balance")).toBeTruthy();
    expect(screen.getByText("Payslip wrong")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Mine" }));
    await waitFor(() => expect(screen.queryByText("Payslip wrong")).toBe(null));
  });

  it("ticket: thread, take, resolve with a note", async () => {
    render(<Ticket t={T1} desk done={() => {}} />);
    expect(screen.getByText("November net is short")).toBeTruthy();
    fireEvent.click(screen.getByText("Take it"));
    await waitFor(() => expect(calls).toContainEqual(["POST", "/helpdesk/t1/take", undefined]));
    fireEvent.change(screen.getByLabelText("Reply"), { target: { value: "Corrected in December" } });
    fireEvent.click(screen.getByText("Resolved"));
    await waitFor(() => expect(calls).toContainEqual(["POST", "/helpdesk/t1/move", { state: "done", note: "Corrected in December" }]));
  });
});
