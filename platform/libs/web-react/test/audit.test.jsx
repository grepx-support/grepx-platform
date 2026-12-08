/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The audit trail: changes as words, a record's history on demand, the page with its filters (only the kinds allowed).
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { changeText, kindLabel, madeText, queryOf, whenText } from "../src/audit/trail.js";

const E = [{ entry_id: "t1", at: "2026-12-08T04:55:17+00:00", actor_name: "Sam Owner", action: "changed", entity_type: "job", entity_id: "j1", entity_label: "J-00050",
  changes: [{ label: "Driver", from: "Tiger", to: "Ali" }, { label: "Sales amount", from: "100.00", to: "125.50" }], note: "" },
  { entry_id: "t2", at: "2026-12-08T05:10:00+00:00", actor_name: "Ari", action: "payment received", entity_type: "invoice", entity_id: "i1", entity_label: "INV-7", changes: [], note: "250.00 by bank" }];
const calls = [];
vi.mock("../src/shell.js", () => ({
  api: vi.fn(async (path) => { calls.push(path); return path.includes("entity_id=j1") ? { entries: [E[0]], kinds: ["job"] } : { entries: E, kinds: ["job", "invoice"] }; }),
  run: vi.fn(async (fn) => fn()), state: { product: { areas: {} } }, can: () => true,
}));
const { History } = await import("../src/audit/History.jsx");
const { AuditTrail } = await import("../src/pages/AuditTrail.jsx");

describe("audit trail words", () => {
  it("a change, a moment, a query, a kind", () => {
    expect(changeText({ label: "Driver", from: "", to: "Ali" })).toBe("Driver: Ali");
    expect(changeText({ label: "Driver", from: "Tiger", to: "" })).toBe("Driver: Tiger → —");
    expect(madeText([{ label: "Date", to: "2026-12-08" }, { label: "Time", to: "10:00" }, { label: "Pax", to: "2" }], 2)).toBe("Date 2026-12-08 · Time 10:00 · +1 more");
    expect(whenText("2026-12-08T04:55:17+00:00")).toMatch(/^\w{3} \d{2} Dec 2026, \d{2}:\d{2}$/);
    expect(queryOf({ entity: "job", who: "", limit: 5 })).toBe("entity=job&limit=5");
    expect([kindLabel("job"), kindLabel("credit_note")]).toEqual(["Job", "Credit note"]);
  });
});

describe("History and the page", () => {
  it("a job's history on demand; the page lists who did what", async () => {
    render(<History entity="job" id="j1" />);
    fireEvent.click(screen.getByText(/Show every change/));
    expect(await screen.findByText("Driver: Tiger → Ali")).toBeTruthy();
    expect(calls.at(-1)).toBe("/audit-trail?entity=job&entity_id=j1&limit=200");
    const open = vi.fn();
    render(<AuditTrail open={open} />);
    expect(await screen.findByText("INV-7")).toBeTruthy();
    expect(screen.getByRole("option", { name: "Invoices" })).toBeTruthy();
    fireEvent.click(screen.getByText("INV-7"));
    expect(open).toHaveBeenCalledWith("invoice", "i1");
    fireEvent.change(screen.getByLabelText("Who"), { target: { value: "ari" } });
    await waitFor(() => expect(calls.at(-1)).toMatch(/who=ari/));
  });
});
