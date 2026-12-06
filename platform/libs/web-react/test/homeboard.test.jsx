/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Customisable home: moves are pure; Customise hides, adds back, resizes and moves tiles; the layout is kept per viewer.
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { before, step } from "../src/home/arrange.js";

const saved = {};
vi.mock("../src/shell.js", () => ({ store: { get: (k, d) => saved[k] ?? d, set: (k, v) => { saved[k] = v; } }, state: { product: { areas: {} } }, can: () => true }));
const { HomeBoard } = await import("../src/home/HomeBoard.jsx");

const W = [{ id: "a", title: "Alpha", size: "s", render: () => <p>alpha body</p> }, { id: "b", title: "Beta", size: "m", render: () => <p>beta body</p> },
  { id: "c", title: "Gamma", render: () => <p>gamma body</p> }];
const titles = () => [...document.querySelectorAll(".k-tile h2")].map((h) => h.textContent);

describe("home moves", () => {
  it("before and step", () => {
    expect(before(["a", "b", "c"], "c", "a")).toEqual(["c", "a", "b"]);
    expect(before(["a", "b"], "a", "a")).toEqual(["a", "b"]);
    expect(step(["a", "b", "c"], "a", 1)).toEqual(["b", "a", "c"]);
    expect(step(["a", "b"], "a", -1)).toEqual(["a", "b"]);
  });
});

describe("home board", () => {
  it("customise: hide, add back, move, resize, reset - kept per viewer", () => {
    render(<HomeBoard storeKey="t" widgets={W} />);
    expect(titles()).toEqual(["Alpha", "Beta", "Gamma"]);
    fireEvent.click(screen.getByText("Customise"));
    fireEvent.click(screen.getByLabelText("Hide Beta"));
    expect(titles()).toEqual(["Alpha", "Gamma"]);
    expect(saved.home_layout_t.hidden).toEqual(["b"]);
    fireEvent.click(screen.getByText("+ Beta"));
    fireEvent.click(screen.getByLabelText("Move Gamma earlier"));
    expect(titles()).toEqual(["Alpha", "Gamma", "Beta"]);
    fireEvent.click(screen.getByLabelText("Width of Alpha: Small"));
    expect(screen.getByLabelText("Width of Alpha: Medium")).toBeTruthy();
    fireEvent.click(screen.getByText("Reset"));
    expect(titles()).toEqual(["Alpha", "Beta", "Gamma"]);
    fireEvent.click(screen.getByText("Done"));
    expect(screen.queryByLabelText("Hide Alpha")).toBe(null);
  });
});
