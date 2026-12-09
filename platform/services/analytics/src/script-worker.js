/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A user script, run for an alert on the server: in a worker thread of its own with the network, the process, timers
// and module loading taken away before any script code runs (the service also starts with Node's permission model:
// no file writes, no child processes). Answers one message with the script's result.
import { registerHooks } from "node:module";
import { parentPort } from "node:worker_threads";
import { run } from "../../../libs/web-react/src/script/run.js";

// Phase Z (security review): every module this worker needs is loaded above. From here on no module may be loaded at
// all - a script that builds `import("node:fs")` out of pieces (past the runner's text check, through the Function
// constructor) is refused here, so it can neither read files nor reach the network.
registerHooks({ resolve(specifier) { throw new Error(`scripts may not load modules (${String(specifier).slice(0, 40)})`); } });

const port = parentPort;
for (const name of ["fetch", "WebSocket", "EventSource", "XMLHttpRequest", "process", "require", "module", "Buffer", "setInterval", "setTimeout", "setImmediate", "queueMicrotask", "SharedArrayBuffer", "Atomics", "Worker", "BroadcastChannel", "MessageChannel"]) {
  try { delete globalThis[name]; } catch { /* not there */ }
  try { Object.defineProperty(globalThis, name, { value: undefined, writable: false, configurable: false }); } catch { /* locked */ }
}
port.once("message", (msg) => {
  let res;
  try { res = run(msg); } catch (err) { res = { ok: false, error: String(err?.message || err) }; }
  port.postMessage(res);
});
