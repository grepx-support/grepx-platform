/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// One round: every alert that is on, grouped by instrument (its bars fetched once), checked with the shared evaluate()
// and reported to the sea, which decides whether it is a new event. An alert that fails is counted, never stops the rest.
import { evaluate } from "../../../libs/web-react/src/alerts/evaluate.js";
import { toBars } from "../../../libs/web-react/src/chart/plots.js";

export const since = (days, now = new Date()) => new Date(now.getTime() - days * 864e5).toISOString().slice(0, 10);

export async function checkAll(sea, { run, days = 500, now } = {}) {
  const alerts = (await sea.alerts()).filter((a) => a.on !== false);
  const groups = new Map();
  for (const a of alerts) { const k = `${a.asset_class}|${a.instrument}`; groups.set(k, [...(groups.get(k) || []), a]); }
  const out = { checked: 0, fired: 0, failed: [] };
  for (const [key, list] of groups) {
    const [ac, inst] = key.split("|");
    let bars;
    try { bars = toBars(await sea.bars(ac, inst, since(days, now))); } catch (err) { out.failed.push({ instrument: inst, error: err.message }); continue; }
    for (const alert of list) {
      try {
        const res = await evaluate(bars, alert, { run });
        const told = await sea.report(alert.id, res);
        out.checked += 1;
        out.fired += told.fired ? 1 : 0;
      } catch (err) { out.failed.push({ alert: alert.id, error: err.message }); }
    }
  }
  return out;
}
