/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Correct one day's attendance: in, out, why. A manager's correction applies at once; anyone else's waits for a yes.
import { useState } from "react";
import { Icon } from "../kit.jsx";
import { api, run } from "../shell.js";
import { fixBody } from "./attendance.js";

export function FixDay({ date, employee_id = "", name = "", done, drawer }) {
  const [f, setF] = useState({ date, clock_in: "09:00", clock_out: "18:00", reason: "" });
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const body = fixBody(f), direct = !!employee_id;
  const send = async () => {
    const ok = await run(() => api(direct ? "/attendance/fix" : "/attendance/my/fix", { method: "POST", body: { ...body, ...(direct ? { employee_id } : {}) } }),
      direct ? "Corrected" : "Sent for approval");
    if (ok) { done?.(); drawer?.close?.(); }
  };
  return (
    <div className="k-form">
      <p className="muted">{name ? `${name} · ` : ""}{date}</p>
      <div className="row"><label>In <input aria-label="In" type="time" value={f.clock_in} onChange={set("clock_in")} /></label>
        <label>Out <input aria-label="Out" type="time" value={f.clock_out} onChange={set("clock_out")} /></label></div>
      <input aria-label="Reason" placeholder={direct ? "Why (kept with the record)" : "Why - your manager sees this"} value={f.reason} onChange={set("reason")} />
      <button type="button" className="btn primary" disabled={!body} onClick={send}><Icon name="check" size={15} /> {direct ? "Correct" : "Ask to correct"}</button>
    </div>
  );
}
