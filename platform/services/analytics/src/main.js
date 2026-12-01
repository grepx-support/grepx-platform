/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The analytics service: every SEAS sea's chart alerts checked every CHECK_EVERY_MIN minutes (or once with --once).
//   SEAS="https://sea1.internal:8800,https://sea2.internal:8800"  SEA_TOKENS="tok1,tok2"  CHECK_EVERY_MIN=15
import { checkAll } from "./check.js";
import { runScript } from "./runner.js";
import { Sea } from "./sea.js";

const urls = (process.env.SEAS || "").split(",").filter(Boolean), tokens = (process.env.SEA_TOKENS || "").split(",");
const seas = urls.map((u, i) => new Sea(u, tokens[i] || tokens[0] || ""));
const every = Math.max(1, Number(process.env.CHECK_EVERY_MIN || 15));

async function round() {
  for (const sea of seas) {
    try { console.log(JSON.stringify({ sea: sea.base, at: new Date().toISOString(), ...(await checkAll(sea, { run: runScript })) })); }
    catch (err) { console.error(JSON.stringify({ sea: sea.base, error: err.message })); }
  }
}

if (!seas.length) { console.error("set SEAS (and SEA_TOKENS) - the seas whose alerts this service checks"); process.exit(2); }
await round();
if (!process.argv.includes("--once")) setInterval(round, every * 60_000);
