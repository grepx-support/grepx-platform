/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The analytics service: alerts grouped by instrument (bars fetched once), checked with the shared rules, reported; a
// script alert runs in a locked-down worker thread; one failing alert does not stop the others.
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkAll } from "../src/check.js";
import { runScript } from "../src/runner.js";
import { evaluate } from "../../../libs/web-react/src/alerts/evaluate.js";

const bars = Array.from({ length: 60 }, (_, i) => ({ time: new Date(Date.UTC(2026, 0, 1) + i * 864e5).toISOString().slice(0, 10), open: 100 + i, high: 101 + i, low: 99 + i, close: 100 + i, volume: 1 }));

function fakeSea(alerts) {
  const calls = { bars: 0, reports: [] };
  return { calls, alerts: async () => alerts, bars: async () => { calls.bars += 1; return bars; }, report: async (id, r) => { calls.reports.push([id, r]); return { fired: r.matched }; } };
}

test("price and indicator alerts, bars fetched once per instrument, failures counted", async () => {
  const sea = fakeSea([
    { id: "a", kind: "price", asset_class: "crypto", instrument: "BTC", op: "above", value: 150 },
    { id: "b", kind: "indicator", asset_class: "crypto", instrument: "BTC", indicator: { type: "rsi" }, op: "above", value: 70 },
    { id: "c", kind: "indicator", asset_class: "crypto", instrument: "BTC", indicator: { type: "nope" }, op: "above", value: 1 },
    { id: "d", kind: "price", asset_class: "crypto", instrument: "BTC", op: "below", value: 1, on: false },
  ]);
  const out = await checkAll(sea, {});
  assert.equal(sea.calls.bars, 1);
  assert.deepEqual(sea.calls.reports.map(([id, r]) => [id, r.matched]), [["a", true], ["b", true]]);
  assert.equal(out.fired, 2);
  assert.equal(out.failed[0].alert, "c");
});

test("crossing needs the turn", async () => {
  const up = await evaluate(bars.slice(0, 52), { kind: "price", op: "crosses_above", value: 150.5 }, {});
  assert.equal(up.matched, true);
  assert.equal((await evaluate(bars, { kind: "price", op: "crosses_above", value: 150.5 }, {})).matched, false);
});

test("a script alert runs in a locked-down worker; module loading is refused", async () => {
  const code = "indicator('Up');\nmarker(close.map((c, i) => i === n - 1), { text: 'new high' });";
  const res = await evaluate(bars.map((b, i) => ({ ...b, time: i })), { kind: "script", script: { code } }, { run: runScript });
  assert.equal(res.matched, true);
  assert.match(res.text, /Up: new high/);
  await assert.rejects(runScript({ code: "import('fs')", bars }), /may not use/);
  await assert.rejects(runScript({ code: "indicator('x'); fetch('http://x')", bars: bars.map((b, i) => ({ ...b, time: i })) }), /not a function|undefined/);
});
