/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Scripts: the user's own indicators and strategies - run (here in-process; in the app in a locked-down worker), their
// lines and markers on the chart, a strategy's backtest with trades on the candles and its report under the chart.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { run } from "../src/script/run.js";
import { packBars, runScript, ScriptError } from "../src/script/client.js";
import { sanitizeResult } from "../src/script/sanitize.js";
import { TEMPLATES } from "../src/script/templates.js";
import { scriptLayer } from "../src/chart/layers.js";
import { toBars } from "../src/chart/plots.js";
import { equityPaths } from "../src/chart/StrategyReport.jsx";
import { PriceChart } from "../src/chart/PriceChart.jsx";

const ROWS = Array.from({ length: 300 }, (_, i) => {
  const c = 100 + 20 * Math.sin(i / 12) + i * 0.05;
  return { time: new Date(Date.UTC(2025, 0, 1) + i * 864e5).toISOString().slice(0, 10), open: c - 0.5, high: c + 1, low: c - 1, close: c, volume: 100 };
});
const BARS = toBars(ROWS);
/** The worker's job, in-process: what tests use instead of a Worker. */
const inline = async ({ code, bars, inputs = {} }) => {
  const r = run({ code, data: packBars(bars), inputs, ctx: { tfSec: 86400 } });
  if (!r.ok) throw new ScriptError(r.error, { line: r.line, logs: r.logs });
  return sanitizeResult(r.result, { bars: bars.length });
};
const EMA_CROSS = TEMPLATES.find((t) => t.label === "EMA cross (long & short)");

describe("script runner", () => {
  it("an indicator script draws its lines and markers", async () => {
    const res = await inline({ code: "indicator('Mid', { overlay: true });\nconst m = ta.sma(close, input('Length', 10));\nplot(m, { title: 'Mid' });\nmarker(ta.crossover(close, m), { shape: 'up', position: 'below' });", bars: BARS });
    expect(res.meta).toMatchObject({ name: "Mid", overlay: true });
    expect(res.inputs[0]).toMatchObject({ title: "Length", def: 10 });
    const layer = scriptLayer("s1", res, BARS);
    expect(layer.plots[0].title).toBe("Mid");
    expect(layer.markers.length).toBeGreaterThan(0);
    expect(layer.markers.every((m, i, a) => !i || a[i - 1].time <= m.time)).toBe(true);
  });
  it("a strategy backtests: trades, equity, figures", async () => {
    const res = await inline({ code: EMA_CROSS.code, bars: BARS });
    const s = res.strategy;
    expect(s.trades.length).toBeGreaterThan(2);
    expect(s.equity.length).toBe(BARS.length);
    expect(Number.isFinite(s.summary.netProfit)).toBe(true);
    expect(scriptLayer("s", res, BARS).markers.some((m) => m.shape === "arrowUp")).toBe(true);
    expect(equityPaths(s.equity, s.buyHold)[0]).toMatch(/^M0\.0,/);
  });
  it("errors name the line; every ready-made script runs", async () => {
    await expect(inline({ code: "indicator('x');\nplot(nope);", bars: BARS })).rejects.toMatchObject({ line: 2 });
    for (const t of TEMPLATES) await expect(inline({ code: t.code, bars: BARS })).resolves.toBeTruthy();
  });
  it("without the built-in worker a script never runs on the page", async () => {
    await expect(runScript({ code: "1", bars: BARS, spawn: () => null })).rejects.toThrow(/cannot run here/);
  });
  it("a script that runs too long is stopped", async () => {
    const worker = { postMessage: vi.fn(), terminate: vi.fn() };
    await expect(runScript({ code: "while(1){}", bars: BARS, spawn: () => worker, timeoutMs: 20 })).rejects.toMatchObject({ halted: true });
    expect(worker.terminate).toHaveBeenCalled();
  });
});

function fakeEngine() {
  const added = [], marks = [];
  const chart = { panes: () => [...new Set(added.map((s) => s.pane))], removeSeries: (s) => added.splice(added.indexOf(s), 1),
    addSeries: (kind, _o, pane) => { const s = { kind, pane, setData: vi.fn(), createPriceLine: vi.fn(), removePriceLine: vi.fn(), attachPrimitive: vi.fn(), getPane: () => ({ setStretchFactor: vi.fn() }) }; added.push(s); return s; },
    priceScale: () => ({ applyOptions: vi.fn() }), timeScale: () => ({ fitContent: vi.fn(), width: () => 800 }), remove: vi.fn(), subscribeCrosshairMove: vi.fn(), unsubscribeCrosshairMove: vi.fn(), applyOptions: vi.fn() };
  return { added, marks, L: { createChart: () => chart, createSeriesMarkers: (_s, m) => marks.push(...m), CandlestickSeries: "candles", LineSeries: "line", HistogramSeries: "hist", LineType: {}, LineStyle: {} } };
}

describe("PriceChart with scripts", () => {
  it("runs a ready strategy from the panel: trades on the candles, the backtest underneath, saved for the team", async () => {
    localStorage.clear();
    const { added, marks, L } = fakeEngine();
    const library = { list: vi.fn(async () => []), save: vi.fn(async (s) => ({ ...s, id: "x1" })), remove: vi.fn() };
    render(<PriceChart bars={ROWS} storageKey="s" load={async () => L} run={inline} library={library} editorLoad={() => new Promise(() => {})} />);
    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: "Scripts" }));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: String(TEMPLATES.indexOf(EMA_CROSS)) } });
    await act(async () => { fireEvent.click(screen.getByText("Run on chart")); });
    await act(async () => {});
    expect(await screen.findByText(/Backtest ·/)).toBeTruthy();
    expect(marks.some((m) => m.shape === "arrowUp")).toBe(true);
    expect(added.filter((s) => s.kind === "line").length).toBeGreaterThan(2);
    await act(async () => { fireEvent.click(screen.getByText("Save")); });
    expect(library.save).toHaveBeenCalledWith(expect.objectContaining({ name: EMA_CROSS.name, code: EMA_CROSS.code }));
    expect(JSON.parse(localStorage.getItem("grepx.chart.indicators.s")).at(-1).type).toBe("script");
  });
});

describe("community scripts", () => {
  it("opens a published script into the editor, likes it, publishes the one being edited", async () => {
    const { ScriptPanel } = await import("../src/script/ScriptPanel.jsx");
    const community = { list: vi.fn(async () => [{ script_id: "mid", name: "Mid line", by: "Ana", likes: 2, kind: "indicator" }]),
      get: vi.fn(async () => ({ name: "Mid line", code: "indicator('Mid');" })), like: vi.fn(async () => ({ likes: 3 })), publish: vi.fn(async (s) => s) };
    render(<ScriptPanel community={community} onRun={vi.fn()} onClose={vi.fn()} editorLoad={() => new Promise(() => {})} />);
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    await act(async () => { fireEvent.click(screen.getByText("Mid line")); });
    expect(screen.getByLabelText("Script code").value).toBe("indicator('Mid');");
    await act(async () => { fireEvent.click(screen.getByLabelText("Like Mid line")); });
    expect(screen.getByText("♥ 3")).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByText("Publish to community")); });
    expect(community.publish).toHaveBeenCalledWith({ name: "Mid line", code: "indicator('Mid');", description: "" });
  });
});
