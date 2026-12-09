/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Market map: the largest first, grouped, tiles filling the map with areas in proportion to size; colours red to green.
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { heatColor, squarify } from "../src/heatmap/treemap.js";
import { groups, layout } from "../src/heatmap/layout.js";
import { Heatmap } from "../src/heatmap/Heatmap.jsx";

const ROWS = [{ id: "a", label: "A", size: 60, change: 2, group: "Tech" }, { id: "b", label: "B", size: 30, change: -1, group: "Tech" },
  { id: "c", label: "C", size: 10, change: 0, group: "Banks" }, { id: "z", label: "Z", size: 0, change: 1, group: "Tech" }];

describe("market map", () => {
  it("tiles fill the map in proportion", () => {
    const t = squarify([6, 3, 1], 0, 0, 100, 100);
    expect(t.reduce((s, r) => s + r.w * r.h, 0)).toBeCloseTo(10000);
    expect(t[0].w * t[0].h).toBeCloseTo(6000);
  });
  it("groups biggest first, rows without size left out", () => {
    const g = groups(ROWS);
    expect(g.map((x) => [x.name, x.value, x.rows.length])).toEqual([["Tech", 90, 2], ["Banks", 10, 1]]);
    expect(layout(g, 400, 200).tiles).toHaveLength(3);
  });
  it("red falls, green rises, grey flat", () => {
    expect(heatColor(-5, 5)).toBe("rgb(246, 53, 56)");
    expect(heatColor(5, 5)).toBe("rgb(48, 204, 90)");
    expect(heatColor(null, 5)).toBe("rgb(46, 48, 56)");
  });
  it("draws a link per tile", () => {
    render(<Heatmap rows={ROWS.map((r) => ({ ...r, href: `#/x/${r.id}` }))} />);
    expect(screen.getByText("A").closest("a").getAttribute("href")).toBe("#/x/a");
    expect(screen.getByText("Tech")).toBeTruthy();
  });
});
