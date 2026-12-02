/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The analytics service's HTTP side (node:http, no framework): POST /scan - a script over many instruments' bars.
// ANALYTICS_TOKEN guards it; ANALYTICS_PORT / ANALYTICS_HOST place it. GET /health for probes.
import { createServer } from "node:http";
import { scan } from "./scan.js";

const MAX_BODY = 64 * 1024 * 1024;

function body(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const parts = [];
    req.on("data", (c) => { size += c.length; if (size > MAX_BODY) { reject(new Error("too large")); req.destroy(); } else parts.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(parts).toString("utf8") || "{}")); } catch (err) { reject(err); } });
    req.on("error", reject);
  });
}

export function handler({ token, run }) {
  return async (req, res) => {
    const send = (status, obj) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
    if (req.method === "GET" && req.url === "/health") return send(200, { ok: true });
    if (!token || req.headers.authorization !== `Bearer ${token}`) return send(401, { detail: { reason: "UNAUTHORIZED" } });
    if (req.method === "POST" && req.url === "/scan") {
      try {
        const b = await body(req);
        if (!b.code || typeof b.bars !== "object") return send(400, { detail: { reason: "INVALID", message: "code and bars are needed" } });
        return send(200, await scan(b, { run }));
      } catch (err) { return send(400, { detail: { reason: "INVALID", message: String(err.message || err) } }); }
    }
    return send(404, { detail: { reason: "NOT_FOUND" } });
  };
}

export const serve = (opts, port, host = "127.0.0.1") => createServer(handler(opts)).listen(port, host);
