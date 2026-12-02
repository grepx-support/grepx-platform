/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// P7: one strategy over many instruments - ranked by net profit, a short history reported not run, the HTTP API guarded.
import assert from "node:assert/strict";
import { test } from "node:test";
import { scan } from "../src/scan.js";
import { handler } from "../src/server.js";
import { runScript } from "../src/runner.js";
import { TEMPLATES } from "../../../libs/web-react/src/script/templates.js";

const series = (drift) => Array.from({ length: 200 }, (_, i) => { const c = 100 * Math.exp(drift * i + 0.05 * Math.sin(i / 7)); return { time: new Date(Date.UTC(2025, 0, 1) + i * 864e5).toISOString().slice(0, 10), open: c, high: c * 1.01, low: c * 0.99, close: c, volume: 1 }; });
const CODE = TEMPLATES.find((t) => t.label === "EMA cross (long & short)").code;

test("ranks instruments by the strategy's result; too-short ones reported", async () => {
  const out = await scan({ code: CODE, bars: { UP: series(0.004), DOWN: series(-0.004), SHORT: series(0.01).slice(0, 10) } }, { run: runScript });
  assert.equal(out.rows.length, 2);
  assert.ok(out.rows[0].net_profit_pct >= out.rows[1].net_profit_pct);
  assert.ok("trades" in out.rows[0] && "signal_now" in out.rows[0]);
  assert.deepEqual(out.failed.map((f) => f.instrument), ["SHORT"]);
});

test("the API needs its token", async () => {
  const h = handler({ token: "t", run: runScript });
  const call = (headers) => new Promise((resolve) => {
    const res = { writeHead: (s) => { res.status = s; }, end: (b) => resolve({ status: res.status, body: JSON.parse(b) }) };
    const req = { method: "POST", url: "/scan", headers, on: (ev, fn) => { if (ev === "data") fn(Buffer.from(JSON.stringify({ code: CODE, bars: { UP: series(0.004) } }))); if (ev === "end") fn(); } };
    h(req, res);
  });
  assert.equal((await call({})).status, 401);
  const ok = await call({ authorization: "Bearer t" });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.rows[0].instrument, "UP");
});
