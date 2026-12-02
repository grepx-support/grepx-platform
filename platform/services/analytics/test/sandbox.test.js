/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Phase Z: a user script cannot load modules in its worker - not plain import (the runner's check) and not an import
// built through the Function constructor (the worker's module hook) - so it can neither read files nor reach the network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Worker } from "node:worker_threads";
import { runScript } from "../src/runner.js";

test("an import built through the Function constructor is refused inside the worker", async () => {
  const w = new Worker(new URL("./fixtures/worker-probe.js", import.meta.url));
  const got = await new Promise((resolve, reject) => { w.on("message", (m) => m.probe && resolve(m.probe)); w.once("error", reject); });
  await w.terminate();
  assert.deepEqual(got, ["rejected", "rejected", "rejected", "rejected"]);
});

test("plain import and require are refused before a worker starts", async () => {
  await assert.rejects(runScript({ code: "indicator('x'); import('node:fs'); plot(close);", bars: [] }), /may not use/);
  await assert.rejects(runScript({ code: "indicator('x'); require('fs'); plot(close);", bars: [] }), /may not use/);
});
