/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Replay and paper trading: the chart shows history up to a chosen day and moves on bar by bar; orders fill against the
// bars that appear (market now, a stop loss when a bar reaches it); the account is the user's, kept in the browser.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { PaperAccount } from "../src/paper/account.js";
import { fillMarkers } from "../src/paper/store.js";
import { PriceChart } from "../src/chart/PriceChart.jsx";

const ROWS = Array.from({ length: 40 }, (_, i) => ({ time: new Date(Date.UTC(2026, 0, 1) + i * 864e5).toISOString().slice(0, 10), open: 100, high: 101, low: 99 - (i === 30 ? 10 : 0), close: 100, volume: 1 }));

describe("paper account", () => {
  it("buys at the market, a bar that reaches the stop closes it, results add up", () => {
    const a = new PaperAccount({ balance: 1000 });
    expect(a.placeOrder({ symbol: "X", side: "buy", qty: 2, sl: 95 }, { price: 100, time: 1 }).ok).toBe(true);
    const fills = a.bar("X", { open: 100, high: 101, low: 90, close: 92 }, 2);
    expect(fills[0]).toMatchObject({ reason: "Stop loss", price: 95 });
    expect(a.positions.X).toBeUndefined();
    expect(a.cash).toBe(990);
    expect(fillMarkers(a, "X").map((m) => m.shape)).toEqual(["arrowUp", "arrowDown"]);
    expect(a.placeOrder({ symbol: "X", side: "buy", qty: 1000 }, { price: 100 }).ok).toBe(false);   // more than the money
  });
});

function fakeEngine() {
  const chart = { panes: () => [0], removeSeries: vi.fn(), addSeries: () => ({ setData: vi.fn(), createPriceLine: vi.fn(), removePriceLine: vi.fn(), attachPrimitive: vi.fn(), getPane: () => ({ setStretchFactor: vi.fn() }) }),
    priceScale: () => ({ applyOptions: vi.fn() }), timeScale: () => ({ fitContent: vi.fn(), width: () => 800 }), remove: vi.fn(), subscribeCrosshairMove: vi.fn(), unsubscribeCrosshairMove: vi.fn(), applyOptions: vi.fn() };
  return { createChart: () => chart, createSeriesMarkers: () => ({ setMarkers: vi.fn() }), CandlestickSeries: "c", LineSeries: "l", HistogramSeries: "h", LineType: {}, LineStyle: {} };
}

describe("PriceChart replay and trade", () => {
  it("replays from a date, buys, and the next bars fill the stop", async () => {
    localStorage.clear();
    const L = fakeEngine();
    render(<PriceChart bars={ROWS} storageKey="p" drawKey="EQ:X" load={async () => L} />);
    await act(async () => {});
    fireEvent.click(screen.getByText(/Replay/));
    fireEvent.change(screen.getByLabelText("Replay from"), { target: { value: "2026-01-29" } });
    expect(screen.getByText("2026-01-29")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Stop loss"), { target: { value: "95" } });
    fireEvent.click(screen.getByText("Buy"));
    expect(screen.getByText(/Long 1/)).toBeTruthy();
    fireEvent.click(screen.getByText("Next bar ⏭"));
    fireEvent.click(screen.getByText("Next bar ⏭"));
    expect(screen.queryByText(/Long 1/)).toBeNull();
    expect(JSON.parse(localStorage.getItem("grepx.paper.account")).trades[0]).toMatchObject({ symbol: "EQ:X", reason: "Stop loss" });
  });
});
