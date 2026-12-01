/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Draws candles and layers (layers.js) with the chart engine (lightweight-charts): overlays on the price, the rest each in
// a panel below; levels as dashed lines; markers (script signals, strategy trades) on the candles. Returns the series
// made so the next draw removes them first.
import { points } from "./plots.js";

const UP = "#2EBD85", DOWN = "#F6465D";

function addPlot(L, chart, plot, layer, pane) {
  const opts = { color: plot.color, priceLineVisible: false, lastValueVisible: !layer.scale && plot.type !== "dots", ...(layer.scale ? { priceScaleId: layer.scale } : {}) };
  if (plot.type === "histogram") return chart.addSeries(L.HistogramSeries, opts, pane);
  return chart.addSeries(L.LineSeries, { ...opts, lineWidth: plot.width ?? 2, ...(plot.type === "step" ? { lineType: L.LineType.WithSteps } : {}),
    ...(plot.type === "dots" ? { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 2 } : {}) }, pane);
}

export function draw(L, chart, bars, layers, old = []) {
  for (const s of old) { try { chart.removeSeries(s); } catch { /* gone */ } }
  const made = [];
  const candles = chart.addSeries(L.CandlestickSeries, { upColor: UP, downColor: DOWN, borderVisible: false, wickUpColor: UP, wickDownColor: DOWN }, 0);
  candles.setData(bars.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));
  made.push(candles);
  const marks = [];
  for (const layer of layers) {
    if (layer.error) continue;
    const pane = layer.overlay ? 0 : chart.panes().length;
    let first = null;
    for (const plot of layer.plots) {
      const s = addPlot(L, chart, plot, layer, pane);
      s.setData(points(bars, layer.out, plot));
      made.push(s);
      first ||= s;
    }
    if (layer.scale === "volume") chart.priceScale("volume", 0).applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    for (const level of layer.levels) (first || candles).createPriceLine({ price: level, color: "#9AA4B2", lineWidth: 1, lineStyle: L.LineStyle.Dashed, axisLabelVisible: false });
    if (!layer.overlay && first) first.getPane?.().setStretchFactor?.(0.35);
    marks.push(...layer.markers);
  }
  if (marks.length && L.createSeriesMarkers) L.createSeriesMarkers(candles, marks.sort((a, b) => a.time - b.time));
  return made;
}
