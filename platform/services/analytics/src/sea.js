/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// One sea's API as the analytics service needs it: the chart alerts, an instrument's daily bars, and reporting a check.
// The token comes from the service's environment, never from a request.
export class Sea {
  constructor(base, token, fetchFn = globalThis.fetch) {
    this.base = base.replace(/\/$/, "");
    this.get = (path) => fetchFn(`${this.base}${path}`, { headers: { Authorization: `Bearer ${token}` } }).then(ok);
    this.post = (path, body) => fetchFn(`${this.base}${path}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(ok);
  }
  alerts() { return this.get("/chart-alerts").then((r) => r.chart_alerts || []); }
  bars(assetClass, instrument, start) { return this.get(`/bars/${encodeURIComponent(assetClass)}?instrument=${encodeURIComponent(instrument)}&start=${start}`).then((r) => r.bars || []); }
  report(id, result) { return this.post(`/chart-alerts/${encodeURIComponent(id)}/check`, result); }
}

async function ok(r) {
  if (!r.ok) throw new Error(`${r.status} ${await r.text().catch(() => "")}`.slice(0, 300));
  return r.json();
}
