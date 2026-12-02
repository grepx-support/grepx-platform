/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Test probe: loads the script worker (which locks module loading), then tries what an escaping script would.
import { parentPort } from "node:worker_threads";
import "../../src/script-worker.js";

const F = [].constructor.constructor;
const tries = ["node:fs", "node:net", "node:process", "node:child_process"];
Promise.allSettled(tries.map((m) => F(`return import(${JSON.stringify(m)})`)())).then((r) => parentPort.postMessage({ probe: r.map((x) => x.status) }));
