/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// An option chain for every product: calls | strike | puts with bid, ask, IV, delta and open interest; the expiry's
// figures - spot, ATM IV, the move the options price in (1 sigma), max pain, put / call ratio - and unusual activity.
// The maths is ta/options.js (Wickline's, MIT); the chain comes from the product (one shape for every provider).
//   <OptionChain chain={chain} onExpiry={(at) => ...} />
import { useMemo } from "react";
import { analyzeChain } from "../ta/options.js";

const n = (v, d = 2) => (v == null || !Number.isFinite(v) ? "-" : v.toLocaleString(undefined, { maximumFractionDigits: d }));
const iv = (v) => (v == null || !Number.isFinite(v) ? "-" : `${(v * 100).toFixed(1)}%`);
const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);

function Side({ c }) {
  if (!c) return <><td /><td /><td /><td /><td /></>;
  return <><td>{n(c.bid)}</td><td>{n(c.ask)}</td><td>{iv(c.iv)}</td><td>{n(c.delta, 3)}</td><td>{n(c.oi, 0)}</td></>;
}

export function OptionChain({ chain, onExpiry, now = Date.now() }) {
  const a = useMemo(() => analyzeChain(chain, { now }), [chain, now]);
  const s = a.stats;
  const near = a.rows.filter((r) => Math.abs(r.strike / s.spot - 1) < 0.35);
  return (
    <div className="sm-opt">
      <div className="row sm-bar">
        <label>Expiry<select value={a.expiry} onChange={(e) => onExpiry?.(Number(e.target.value))}>{a.expiries.map((x) => <option key={x.at} value={x.at}>{day(x.at)}</option>)}</select></label>
        <span className="small">Spot <b>{n(s.spot)}</b> · {n(s.days, 1)} days · ATM IV <b>{iv(s.atmIv)}</b> · expected move ±{n(s.sigmaMove)} ({n(s.sigmaPct, 1)}%)
          · max pain <b>{n(s.maxPain)}</b> · put/call OI {n(s.pcOi)} · {a.source}{a.delayed ? " (delayed)" : ""}</span>
      </div>
      <div className="sm-opt-table"><table><thead><tr><th colSpan={5}>Calls</th><th /><th colSpan={5}>Puts</th></tr>
        <tr><th>Bid</th><th>Ask</th><th>IV</th><th>Delta</th><th>OI</th><th>Strike</th><th>Bid</th><th>Ask</th><th>IV</th><th>Delta</th><th>OI</th></tr></thead>
        <tbody>{near.map((r) => (
          <tr key={r.strike} className={r.strike === s.atmStrike ? "atm" : ""}><Side c={r.call} /><th className={r.strike < s.spot ? "itm-c" : "itm-p"}>{n(r.strike)}</th><Side c={r.put} /></tr>))}</tbody></table></div>
      {a.unusual?.length ? <p className="small">Unusual activity: {a.unusual.slice(0, 6).map((u) => `${u.type === "C" ? "call" : "put"} ${n(u.strike)} (${n(u.volume, 0)} vs ${n(u.oi, 0)} OI)`).join(" · ")}</p> : null}
    </div>
  );
}
