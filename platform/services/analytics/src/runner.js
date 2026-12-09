/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Runs an alert's script away from the service (script-worker.js), stopped after a time limit; refuses code that could
// load modules. -> the script's checked result (the browser's sanitize rules).
import { Worker } from "node:worker_threads";
import { packBars } from "../../../libs/web-react/src/script/client.js";
import { sanitizeResult } from "../../../libs/web-react/src/script/sanitize.js";

const WORKER = new URL("./script-worker.js", import.meta.url);
const FORBIDDEN = /\bimport\s*\(|\brequire\s*\(|\bprocess\b|\bglobalThis\b/;

export function runScript({ code, bars, inputs = {}, timeoutMs = 5000 }) {
  if (FORBIDDEN.test(code)) return Promise.reject(new Error("this script uses names a server-side alert may not use"));
  return new Promise((resolve, reject) => {
    const w = new Worker(WORKER, { resourceLimits: { maxOldGenerationSizeMb: 256 } });
    const timer = setTimeout(() => { w.terminate(); reject(new Error(`stopped after ${timeoutMs / 1000} s`)); }, timeoutMs);
    w.once("message", (res) => {
      clearTimeout(timer); w.terminate();
      if (!res.ok) { reject(new Error(res.error)); return; }
      try { resolve(sanitizeResult(res.result, { bars: bars.length })); } catch (err) { reject(err); }
    });
    w.once("error", (err) => { clearTimeout(timer); reject(err); });
    w.postMessage({ code, data: packBars(bars), inputs, ctx: { tfSec: 86400 } });
  });
}
