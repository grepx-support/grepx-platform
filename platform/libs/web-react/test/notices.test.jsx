/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The shared Notices page: who a choice reaches, Send only when ready, the body posted, the sent list.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { body, reach } from "../src/pages/notices.js";

const posted = [];
vi.mock("../src/shell.js", () => ({
  api: vi.fn(async (path, opts) => {
    if (opts?.method === "POST") { posted.push(opts.body); return { id: "n9", people: 1, messages: 2 }; }
    return { departments: ["Sales", "Tech"], sites: [{ id: "s1", name: "Pune" }],
      people: [{ id: "e1", name: "Asha", department: "Tech", site: "s1" }, { id: "e2", name: "Ben", department: "Sales", site: "" }],
      sent: [{ id: "n1", subject: "Diwali", at: "2026-11-01T10:00", people: 2, channels: ["email"], sent: 2, failed: 1 }] };
  }),
  run: vi.fn(async (fn) => fn()), state: { product: { areas: {} } }, can: () => true,
}));

const { Notices } = await import("../src/pages/Notices.jsx");
const PEOPLE = [{ id: "e1", department: "Tech", site: "s1" }, { id: "e2", department: "Sales", site: "" }];

describe("notices rules", () => {
  it("reach and body", () => {
    expect(reach(PEOPLE, "all", []).length).toBe(2);
    expect(reach(PEOPLE, "departments", ["Tech"]).map((p) => p.id)).toEqual(["e1"]);
    expect(reach(PEOPLE, "sites", ["s1"]).map((p) => p.id)).toEqual(["e1"]);
    expect(body({ scope: "sites", chosen: [], subject: "", text: "Hi", channels: ["email"] })).toBe(null);
    expect(body({ scope: "all", chosen: [], subject: " S ", text: " Hi ", channels: ["app"] })).toEqual({ subject: "S", text: "Hi", channels: ["app"], audience: {} });
  });
});

describe("notices page", () => {
  it("sends to a department and lists what was sent", async () => {
    render(<Notices />);
    expect(await screen.findByText("Diwali")).toBeTruthy();
    expect(screen.getByText("1 failed")).toBeTruthy();
    expect(screen.getByText("Send").closest("button").disabled).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "Departments" }));
    fireEvent.click(screen.getByRole("button", { name: "Tech" }));
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Townhall at 4" } });
    expect(screen.getByText("1 person")).toBeTruthy();
    fireEvent.click(screen.getByText("Send"));
    await waitFor(() => expect(posted).toEqual([{ subject: "", text: "Townhall at 4", channels: ["email", "app"], audience: { departments: ["Tech"] } }]));
  });
});
