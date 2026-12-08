/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// My expenses: the rules (claim reference, receipt ref, what is sent) and the page - claim with a receipt, see and withdraw my claims.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { claimBody, newRef, receiptRef, stateOf } from "../src/pages/expenses.js";
import { amountOf } from "../src/pages/Approvals.jsx";

const calls = [];
vi.mock("../src/shell.js", () => ({
  api: vi.fn(async (path, opts) => {
    calls.push([opts?.method || "GET", path, opts?.body]);
    if (path === "/my/expenses" && !opts) return { employee_id: "e7", currency: "INR", categories: [{ id: "travel", label: "Travel" }, { id: "meals", label: "Meals" }],
      claims: [{ approval_id: "a1", title: "Asha claims Taxi", amount: 45000, currency: "INR", state: "pending", details: [{ k: "What for", v: "Taxi to client" }, { k: "Spent on", v: "2026-12-01" }] }] };
    if (path === "/my/attachments") return { id: "m9" };
    return {};
  }),
  run: vi.fn(async (fn) => fn()), state: { product: { areas: {} } }, can: () => true,
}));

const { MyExpenses } = await import("../src/pages/MyExpenses.jsx");

describe("expense rules", () => {
  it("makes references, the receipt ref and the body; says how a claim stands", () => {
    expect(newRef(() => 0)).toBe("AAAAAAAA");
    expect(newRef()).toMatch(/^[A-Za-z0-9]{8}$/);
    expect(receiptRef("Ab12Cd34", "e7")).toBe("expense:Ab12Cd34.e7");
    expect(claimBody({ category: "travel", date: "2026-12-01", what: " Taxi ", amount: "450" }, "r1", "m1"))
      .toEqual({ ref: "r1", date: "2026-12-01", category: "travel", what: "Taxi", amount: 450, file_id: "m1" });
    expect(claimBody({ category: "", date: "2026-12-01", what: "Taxi", amount: "450" }, "r1")).toBeNull();
    expect(claimBody({ category: "travel", date: "2026-12-01", what: "Taxi", amount: "0" }, "r1")).toBeNull();
    expect(stateOf("approved").tone).toBe("good");
    expect(amountOf({ amount: 45000, currency: "INR" })).toMatch(/^INR 450\.00$/);
    expect(amountOf({})).toBe("");
  });
});

describe("my expenses page", () => {
  it("claims with the receipt filed under the claim, lists my claims, withdraws a waiting one", async () => {
    const { container } = render(<MyExpenses />);
    expect(await screen.findByText("Taxi to client")).toBeTruthy();
    const send = screen.getByText("Send for approval").closest("button");
    expect(send.disabled).toBe(true);
    fireEvent.click(screen.getByText("Travel"));
    fireEvent.change(screen.getByPlaceholderText(/Taxi to the client/), { target: { value: "Cab to airport" } });
    fireEvent.change(container.querySelector('input[type="number"]'), { target: { value: "820" } });
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [new File(["x"], "bill.pdf", { type: "application/pdf" })] } });
    expect(send.disabled).toBe(false);
    fireEvent.click(send);
    await waitFor(() => expect(calls.find((c) => c[0] === "POST" && c[1] === "/my/expenses")).toBeTruthy());
    const upload = calls.find((c) => c[1] === "/my/attachments")[2], claim = calls.find((c) => c[0] === "POST" && c[1] === "/my/expenses")[2];
    expect(upload.ref).toBe(`expense:${claim.ref}.e7`);
    expect(claim).toMatchObject({ category: "travel", what: "Cab to airport", amount: 820, file_id: "m9" });
    fireEvent.click(screen.getByText("Withdraw"));
    await waitFor(() => expect(calls.map((c) => c[1])).toContain("/approval-requests/a1/withdraw"));
  });
});
