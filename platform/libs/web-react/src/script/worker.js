/*
 * From Wickline (https://github.com/grepx-support/wickline), public/js/script-worker.js, MIT License,
 * Copyright (c) 2026 Wickline contributors - see THIRD_PARTY_NOTICES.md at the platform root. The worker: takes away the network, storage and
 * messaging before any user script runs, then answers {id, code, data, inputs, ctx} with run()'s result.
 */
import { run } from './run.js';

// Scripts can be shared publicly, so take away everything that reaches the network, the app's
// storage or the page before any script runs. (`(() => {}).constructor('return this')()` gets around
// the BLOCKED names below, so they have to be gone from the worker itself.) The worker's own way to
// talk to the page is kept here first, out of the scripts' reach. Each script also runs in a worker
// of its own (scripts.js), so anything a script changes in here can only affect that script.
// The desktop app also serves this file with a Content-Security-Policy that blocks all network access.
const post = self.postMessage.bind(self);
const listen = typeof self.addEventListener === 'function' ? self.addEventListener.bind(self) : null;
const NETWORK = ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'EventSource', 'WebTransport', 'importScripts',
  'indexedDB', 'caches', 'BroadcastChannel', 'Worker', 'SharedWorker', 'navigator', 'Request', 'cookieStore'];
// Messages and events: a script can't post results of its own, listen in, or stop the worker.
const MESSAGING = ['postMessage', 'addEventListener', 'removeEventListener', 'dispatchEvent', 'onmessage', 'onmessageerror',
  'close', 'Notification'];
const REMOVE = [...NETWORK, ...MESSAGING];
for (let o = self; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) {
  for (const name of REMOVE) {
    try {
      if (Object.prototype.hasOwnProperty.call(o, name)) delete o[name];
    } catch { /* ignore */ }
  }
}
for (const name of REMOVE) {
  if (!listen && name === 'onmessage') continue; // the Node tests' stand-in worker is driven through self.onmessage
  try { Object.defineProperty(self, name, { value: undefined, writable: false, configurable: false }); } catch { /* ignore */ }
}

const onMessage = ({ data: msg }) => {
  const started = performance.now();
  let res;
  try {
    res = run(msg);
  } catch (e) {
    res = { ok: false, error: String(e?.message || e), line: null, logs: [] };
  }
  res.ms = Math.round(performance.now() - started);
  try {
    const transfer = res.ok ? res.result.plots.map((p) => p.values.buffer) : [];
    const st = res.ok && res.result.strategy;
    if (st) transfer.push(st.equity.buffer, st.drawdown.buffer, st.buyHold.buffer);
    post({ id: msg.id, ...res }, transfer);
  } catch (e) {
    // e.g. a result that can't be copied to the page
    post({ id: msg.id, ok: false, error: `The result can't be sent to the chart: ${String(e?.message || e)}`, line: null, logs: [], ms: res.ms });
  }
};
// A listener (not `onmessage`), added with the function kept before the scripts' reach was cut.
if (listen) listen('message', onMessage);
else self.onmessage = onMessage; // the Node tests' stand-in worker
