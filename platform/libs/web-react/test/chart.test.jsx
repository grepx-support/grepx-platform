/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// PriceChart: a sea's bars as candles, indicators picked from the catalogue and kept per chart, each indicator's lines
// on the price or in a panel. The chart engine is faked (no canvas in tests).
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { INDICATORS, rsi, sma } from "../src/ta/indicators.js";
import { DEFAULT, catalogue, compute, instance, loadPicked, points, savePicked, toBars } from "../src/chart/plots.js";
import { PriceChart } from "../src/chart/PriceChart.jsx";

const ROWS = Array.from({ length: 60 }, (_, i) => ({ time: `2026-10-${String((i % 30) + 1).padStart(2, "0")}`.replace(/^2026-10/, i < 30 ? "2026-10" : "2026-11"),
  open: 100 + i, high: 102 + i, low: 99 + i, close: 101 + i, volume: 10 }));
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

describe("chart rules", () => {
  it("bars in UTC seconds, oldest first, none without a close", () => {
    const b = toBars([{ time: "2026-12-02", close: 2 }, { time: "2026-12-01", open: 1, high: 3, low: 0.5, close: 2 }, { time: "2026-12-03", close: null }]);
    expect(b.map((x) => x.time)).toEqual([Date.UTC(2026, 11, 1) / 1000, Date.UTC(2026, 11, 2) / 1000]);
    expect(b[1]).toMatchObject({ open: 2, high: 2, low: 2, volume: 0 });
  });
  it("the indicators work out as expected", () => {
    expect(sma([1, 2, 3, 4], 2).slice(1)).toEqual([1.5, 2.5, 3.5]);
    expect(rsi(Array.from({ length: 30 }, (_, i) => i), 14).at(-1)).toBe(100);
    expect(Object.keys(INDICATORS).length).toBeGreaterThanOrEqual(100);
  });
  it("an indicator's lines as chart points, gaps kept", () => {
    const bars = toBars(ROWS), { def, out } = compute(bars, instance({ type: "sma", params: { length: 5 } }));
    const p = points(bars, out, def.plots[0]);
    expect(p[0]).toEqual({ time: bars[0].time });
    expect(p[4].value).toBeCloseTo(103);
  });
  it("the catalogue finds by name or category; picks are kept per chart", () => {
    expect(catalogue("bollinger").map((x) => x.type)).toContain("bb");
    expect(catalogue("oscillators").length).toBeGreaterThan(3);
    const store = memory();
    expect(loadPicked("x", store)).toEqual(DEFAULT);
    savePicked("x", [{ id: "a", type: "ema", params: { length: 9 } }], store);
    expect(loadPicked("x", store)[0].type).toBe("ema");
    expect(instance({ type: "nope" })).toBeNull();
  });
});

function fakeEngine() {
  const added = [];
  const series = (kind, pane) => ({ kind, pane, setData: vi.fn(), createPriceLine: vi.fn(), removePriceLine: vi.fn(), attachPrimitive: vi.fn(), getPane: () => ({ setStretchFactor: vi.fn() }) });
  const chart = { panes: () => [...new Set(added.map((s) => s.pane))], addSeries: (kind, _o, pane) => { const s = series(kind, pane); added.push(s); return s; },
    removeSeries: (s) => added.splice(added.indexOf(s), 1), priceScale: () => ({ applyOptions: vi.fn() }), timeScale: () => ({ fitContent: vi.fn(), width: () => 800 }), remove: vi.fn(), subscribeCrosshairMove: vi.fn(), unsubscribeCrosshairMove: vi.fn(), applyOptions: vi.fn() };
  return { added, L: { createChart: () => chart, CandlestickSeries: "candles", LineSeries: "line", HistogramSeries: "hist", LineType: {}, LineStyle: {} } };
}

describe("PriceChart", () => {
  it("draws candles, volume, an average on the price and RSI in a panel; adds one from the picker", async () => {
    localStorage.clear();
    const { added, L } = fakeEngine();
    render(<PriceChart bars={ROWS} storageKey="t" load={async () => L} />);
    await act(async () => {});
    expect(added.map((s) => [s.kind, s.pane])).toEqual([["candles", 0], ["hist", 0], ["line", 0], ["line", 1]]);
    expect(screen.getByText("SMA 50 close")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Indicator" }));
    fireEvent.change(screen.getByPlaceholderText(/Search \d+ indicators/), { target: { value: "macd" } });
    await act(async () => { fireEvent.click(screen.getAllByRole("button", { name: /MACD/ })[0]); });
    expect(added.filter((s) => s.pane === 2).length).toBeGreaterThan(0);
    expect(JSON.parse(localStorage.getItem("grepx.chart.indicators.t")).map((x) => x.type)).toEqual(["volume", "sma", "rsi", "macd"]);
  });
});

describe("PriceChart layouts and drawing tools", () => {
  it("saves the chart's indicators as a team layout and puts a saved one on; shows the drawing tools", async () => {
    localStorage.clear();
    const { L } = fakeEngine();
    const saved = [{ id: "swing", name: "Swing", items: [{ id: "x", type: "ema", params: { length: 9 } }] }];
    const layouts = { list: vi.fn(async () => saved), save: vi.fn(async (l) => l), remove: vi.fn() };
    render(<PriceChart bars={ROWS} storageKey="l" layouts={layouts} load={async () => L} />);
    await act(async () => {});
    fireEvent.change(screen.getByLabelText("Layout name"), { target: { value: "Mine" } });
    await act(async () => { fireEvent.click(screen.getByText("Save layout")); });
    expect(layouts.save.mock.calls[0][0]).toMatchObject({ name: "Mine", items: [{ type: "volume" }, { type: "sma" }, { type: "rsi" }] });
    await act(async () => { fireEvent.change(screen.getByLabelText("Put a saved layout on this chart"), { target: { value: "swing" } }); });
    expect(screen.getByText("EMA 9 close")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Draw" }));
    expect(screen.getByRole("toolbar", { name: "Drawing tools" })).toBeTruthy();
    expect(screen.getByTitle("Fib retracement")).toBeTruthy();
  });
});

describe("PriceChart alerts", () => {
  it("makes a price alert at the last close and one on a chart indicator", async () => {
    localStorage.clear();
    const { L } = fakeEngine();
    const alerts = { list: vi.fn(async () => []), save: vi.fn(async (a) => a), remove: vi.fn() };
    render(<PriceChart bars={ROWS} storageKey="a" alerts={alerts} where={{ asset_class: "crypto", instrument: "CRYPTO:BTC" }} load={async () => L} />);
    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: "Alert" }));
    await act(async () => { fireEvent.click(screen.getByText("Create alert")); });
    expect(alerts.save.mock.calls[0][0]).toMatchObject({ kind: "price", op: "crosses_above", value: 160, asset_class: "crypto", instrument: "CRYPTO:BTC" });
    fireEvent.change(screen.getByLabelText("When"), { target: { value: "i2" } });
    fireEvent.change(screen.getByLabelText("Level"), { target: { value: "70" } });
    await act(async () => { fireEvent.click(screen.getByText("Create alert")); });
    expect(alerts.save.mock.calls[1][0]).toMatchObject({ kind: "indicator", indicator: { type: "rsi" }, value: 70 });
  });
});
