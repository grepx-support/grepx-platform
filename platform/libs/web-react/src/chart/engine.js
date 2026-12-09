/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The chart engine behind every PriceChart: TradingView's lightweight-charts (Apache-2.0), loaded only when a chart opens
// (its own chunk). Products that show charts install it (npm i lightweight-charts).
export { createChart, createSeriesMarkers, CandlestickSeries, HistogramSeries, LineSeries, LineStyle, LineType } from "lightweight-charts";
