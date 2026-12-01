/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Draws candles and layers (layers.js) with the chart engine (lightweight-charts): overlays on the price, the rest each in
// a panel below; levels as dashed lines; markers (script signals, strategy trades) on the candles. The candle series
// lives as long as the chart (drawings hang on it); what a draw adds is returned so the next draw removes it first.
import { points } from "./plots.js";

const UP = "#2EBD85", DOWN = "#F6465D";

function addPlot(L, chart, plot, layer, pane) {
  const opts = { color: plot.color, priceLineVisible: false, lastValueVisible: !layer.scale && plot.type !== "dots", ...(layer.scale ? { priceScaleId: layer.scale } : {}) };
  if (plot.type === "histogram") return chart.addSeries(L.HistogramSeries, opts, pane);
  return chart.addSeries(L.LineSeries, { ...opts, lineWidth: plot.width ?? 2, ...(plot.type === "step" ? { lineType: L.LineType.WithSteps } : {}),
    ...(plot.type === "dots" ? { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 2 } : {}) }, pane);
}

/** The candle series, made once per chart (drawings attach to it, so it must outlive redraws). */
export function candleSeries(L, chart) {
  return chart.addSeries(L.CandlestickSeries, { upColor: UP, downColor: DOWN, borderVisible: false, wickUpColor: UP, wickDownColor: DOWN }, 0);
}

/** Puts the bars in the candles and the layers around them; removes what the last draw made. -> {made, markers}. */
export function draw(L, chart, candles, bars, layers, old = { made: [], markers: null }) {
  for (const s of old.made) { try { chart.removeSeries(s); } catch { /* gone */ } }
  for (const line of old.lines || []) { try { candles.removePriceLine(line); } catch { /* gone */ } }
  const made = [], lines = [];
  candles.setData(bars.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));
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
    for (const level of layer.levels) {
      const line = (first || candles).createPriceLine({ price: level, color: "#9AA4B2", lineWidth: 1, lineStyle: L.LineStyle.Dashed, axisLabelVisible: false });
      if (!first) lines.push(line);
    }
    if (!layer.overlay && first) first.getPane?.().setStretchFactor?.(0.35);
    marks.push(...layer.markers);
  }
  const sorted = marks.sort((a, b) => a.time - b.time);
  let markers = old.markers;
  if (markers) markers.setMarkers(sorted);
  else if (sorted.length && L.createSeriesMarkers) markers = L.createSeriesMarkers(candles, sorted);
  return { made, lines, markers };
}
