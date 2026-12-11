/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// One record's audit trail, in its panel: who changed what and when, field by field - loaded when asked for.
//   <History entity="job" id={job.job_id} />
// extra(entry) may add something of the product's under an entry (a job's photo under "photo", say).
import { useState } from "react";
import { api } from "../shell.js";
import { changeText, queryOf, whenText } from "./trail.js";

export function History({ entity, id, extra }) {
  const [rows, setRows] = useState(null), [failed, setFailed] = useState("");
  const load = () => api(`/audit-trail?${queryOf({ entity, entity_id: id, limit: 200 })}`).then((r) => setRows(r.entries), (e) => setFailed(e.message || "Not available"));
  if (failed) return <p className="muted small">{failed}</p>;
  if (!rows) return <button type="button" className="btn small ghost" onClick={load}>Show every change (who, what, when)</button>;
  if (!rows.length) return <p className="muted small">No changes recorded yet.</p>;
  return (
    <ol className="k-trail">{rows.map((e) => (
      <li key={e.entry_id}>
        <div><b>{e.actor_name || "system"}</b> {e.action}<small>{whenText(e.at)}</small></div>
        {e.changes?.length ? <ul>{e.changes.map((c, i) => <li key={i}>{changeText(c)}</li>)}</ul> : null}
        {e.note ? <p className="muted small">{e.note}</p> : null}
        {extra ? extra(e) : null}
      </li>))}</ol>);
}
