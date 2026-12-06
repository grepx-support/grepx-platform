/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The shared Approvals page: waiting requests with their lines, yes goes straight, no needs a note; my own can be withdrawn.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const calls = [];
vi.mock("../src/shell.js", () => ({
  api: vi.fn(async (path, opts) => {
    calls.push([opts?.method || "GET", path]);
    if (path === "/approval-requests") return { waiting: [{ approval_id: "a1", title: "Asha asks to update their details", by_name: "Asha", at: "2026-12-06T10:00:00Z",
      details: [{ k: "bank account", v: "...7890" }] }], asked: [{ approval_id: "a2", title: "My change", state: "pending", at: "2026-12-05T09:00:00Z" }] };
    return {};
  }),
  run: vi.fn(async (fn) => fn()), state: { product: { areas: {} } }, can: () => true,
}));

const { Approvals } = await import("../src/pages/Approvals.jsx");

describe("approvals page", () => {
  it("shows what is asked, approves in one click, refuses only with a note, withdraws my own", async () => {
    render(<Approvals />);
    expect(await screen.findByText("Asha asks to update their details")).toBeTruthy();
    expect(screen.getByText("...7890")).toBeTruthy();
    expect(screen.getByText("Not approved").disabled).toBe(true);
    fireEvent.click(screen.getByText("Approve"));
    await waitFor(() => expect(calls).toContainEqual(["POST", "/approval-requests/a1/decide"]));
    fireEvent.click(screen.getByText("Withdraw"));
    await waitFor(() => expect(calls).toContainEqual(["POST", "/approval-requests/a2/withdraw"]));
  });
});
