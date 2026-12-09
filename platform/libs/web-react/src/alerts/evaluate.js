/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Chart alerts, pure: is an alert's condition true on the last bar? The same code runs in the browser (a preview when
// one is made) and in the analytics service on the data servers (platform/services/analytics), which checks every
// alert after new prices and tells the sea; the sea keeps the events and sends them on. Kinds:
//   price      {op, value}                      close above / below / crossing a level
//   indicator  {indicator: {type, params}, plot, op, value}   an indicator's line against a level (RSI 14 above 70)
//   script     {script: {code}, inputs}         a script's marker or a strategy's entry / exit on the last bar
import { INDICATORS, defaultParams } from "../ta/indicators.js";

export const OPS = { above: "is above", below: "is below", crosses_above: "crosses above", crosses_below: "crosses below" };

/** Two last values and an op -> true / false. */
export function test(op, prev, last, value) {
  if (!Number.isFinite(last)) return false;
  if (op === "above") return last > value;
  if (op === "below") return last < value;
  if (!Number.isFinite(prev)) return false;
  if (op === "crosses_above") return prev <= value && last > value;
  if (op === "crosses_below") return prev >= value && last < value;
  throw new Error(`unknown op '${op}'`);
}

/** The series an alert watches: closes, or an indicator's plot. */
export function watched(bars, alert) {
  if (alert.kind === "price") return { series: bars.map((b) => b.close), label: "Price" };
  const ind = alert.indicator || {}, def = INDICATORS[ind.type];
  if (!def) throw new Error(`unknown indicator '${ind.type}'`);
  const out = def.calc(bars, { ...defaultParams(ind.type), ...(ind.params || {}) }, { tfSec: 86400 });
  const plot = alert.plot || def.plots[0].key;
  if (!out[plot]) throw new Error(`${def.short} has no line '${plot}'`);
  return { series: out[plot], label: `${def.short} ${def.plots.find((p) => p.key === plot)?.title || plot}` };
}

/** bars + alert -> {matched, value, text} (script alerts: run = a script runner, see script/client.js / run.js). */
export async function evaluate(bars, alert, { run } = {}) {
  if (!bars.length) return { matched: false, value: null, text: "no prices" };
  if (alert.kind === "script") {
    const res = await run({ code: alert.script.code, bars, inputs: alert.inputs || {} });
    const last = bars.length - 1;
    const marker = res.markers.find((m) => m.i === last);
    const trade = (res.strategy?.markers || []).find((m) => m.i === last);
    const what = trade ? `${trade.kind} ${trade.side || ""}`.trim() : marker?.text || (marker ? "signal" : "");
    return { matched: !!(marker || trade), value: bars[last].close, text: what ? `${res.meta.name}: ${what}` : "" };
  }
  const { series, label } = watched(bars, alert);
  const n = series.length, last = series[n - 1], prev = series[n - 2];
  const matched = test(alert.op, prev, last, Number(alert.value));
  return { matched, value: Number.isFinite(last) ? last : null, text: `${label} ${OPS[alert.op]} ${alert.value} (now ${Number.isFinite(last) ? last.toFixed(4) : "-"})` };
}
