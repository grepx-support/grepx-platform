/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Runs a user script (indicator or strategy) away from the page: each run in a Web Worker of its own (worker.js takes
// away the network and storage first), stopped after a time limit; the answer is checked (sanitize.js) before the chart
// uses it. The worker's code is built into the product's bundle as text (tools/build.mjs: __GREPX_SCRIPT_WORKER__) and
// started from a blob, so no extra file is served. Without it scripts do not run - never on the page itself.
//   const result = await runScript({ code, bars, inputs })   // throws ScriptError {line, logs, halted}
/* global __GREPX_SCRIPT_WORKER__ */
import { sanitizeResult } from "./sanitize.js";

export class ScriptError extends Error {
  constructor(message, { line = null, logs = [], halted = false } = {}) { super(message); Object.assign(this, { line, logs, halted }); }
}

const SOURCE = typeof __GREPX_SCRIPT_WORKER__ === "string" ? __GREPX_SCRIPT_WORKER__ : null;

/** A fresh worker from the built-in source; null when this bundle has none. */
export function spawnWorker() {
  if (!SOURCE || typeof Worker === "undefined") return null;
  const url = URL.createObjectURL(new Blob([SOURCE], { type: "text/javascript" }));
  const w = new Worker(url, { type: "module" });
  URL.revokeObjectURL(url);
  return w;
}

/** Bars -> the columns the worker takes (sent without copying). */
export function packBars(bars) {
  const n = bars.length, col = () => new Float64Array(n);
  const data = { time: col(), open: col(), high: col(), low: col(), close: col(), volume: col() };
  bars.forEach((b, i) => { for (const k of Object.keys(data)) data[k][i] = b[k]; });
  return data;
}

let seq = 0;
export function runScript({ code, bars, inputs = {}, ctx = {}, timeoutMs = 5000, spawn = spawnWorker }) {
  const worker = spawn();
  if (!worker) return Promise.reject(new ScriptError("Scripts cannot run here (the script engine is not in this build)."));
  const id = ++seq, data = packBars(bars);
  return new Promise((resolve, reject) => {
    const done = (fn, v) => { clearTimeout(timer); worker.terminate(); fn(v); };
    const timer = setTimeout(() => done(reject, new ScriptError(`Stopped after ${timeoutMs / 1000} s - the script runs too long.`, { halted: true })), timeoutMs);
    worker.onerror = (e) => { e.preventDefault?.(); done(reject, new ScriptError(String(e.message || "The script engine failed"))); };
    worker.onmessage = ({ data: msg }) => {
      if (!msg || msg.id !== id) return;
      if (!msg.ok) { done(reject, new ScriptError(String(msg.error || "Error").slice(0, 500), { line: msg.line || null, logs: msg.logs || [] })); return; }
      try { done(resolve, { ...sanitizeResult(msg.result, { bars: bars.length }), ms: msg.ms || 0 }); } catch (err) { done(reject, new ScriptError(err.message)); }
    };
    worker.postMessage({ id, code, data, inputs, ctx: { tfSec: 86400, ...ctx } }, Object.values(data).map((a) => a.buffer));
  });
}
