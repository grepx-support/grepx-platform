/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The audit trail page (every product): who did what to which record and when, field by field - filter by kind (only
// the kinds this person may see), who, words and dates; click a record to open it (the product's open(entity, id)).
import { useState } from "react";
import { DataTable } from "../DataTable.jsx";
import { Empty, PageHead } from "../kit.jsx";
import { Loaded, useLoad } from "../hooks.jsx";
import { api } from "../shell.js";
import { changeText, kindLabel, madeText, queryOf, whenText } from "../audit/trail.js";

const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

export function AuditTrail({ open = null, title = "Audit trail" }) {
  const [f, setF] = useState({ entity: "", who: "", q: "", start: daysAgo(7), end: today() });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const load = useLoad(() => api(`/audit-trail?${queryOf({ ...f, limit: 1000 })}`), [f.entity, f.who, f.q, f.start, f.end]);
  return (
    <>
      <PageHead title={title} icon="shield" subtitle="Every change, with who made it and when - kept for good, never edited." />
      <div className="card k-section k-trail-filters">
        <Loaded state={load}>{(d) => (
          <select aria-label="Kind" value={f.entity} onChange={(e) => set("entity", e.target.value)}>
            <option value="">Everything</option>{d.kinds.map((k) => <option key={k} value={k}>{kindLabel(k)}s</option>)}</select>)}</Loaded>
        <input aria-label="Who" placeholder="Who (name)" value={f.who} onChange={(e) => set("who", e.target.value)} />
        <input aria-label="Search" type="search" placeholder="Number, field, value…" value={f.q} onChange={(e) => set("q", e.target.value)} />
        <label>From <input type="date" value={f.start} max={f.end} onChange={(e) => set("start", e.target.value)} /></label>
        <label>To <input type="date" value={f.end} min={f.start} onChange={(e) => set("end", e.target.value)} /></label>
      </div>
      <Loaded state={load}>{(d) => (d.entries.length ? (
        <section className="card k-section">
          <DataTable rows={d.entries} onRow={open ? (e) => e.entity_id && open(e.entity_type, e.entity_id) : undefined} columns={[
            { key: "at", label: "When", render: (e) => whenText(e.at) },
            { key: "actor_name", label: "Who", render: (e) => <b>{e.actor_name || "system"}</b> },
            { key: "entity_label", label: "What", render: (e) => <>{kindLabel(e.entity_type)} <b>{e.entity_label}</b></> },
            { key: "action", label: "Did" },
            { key: "changes", label: "Changes", render: (e) => (e.changes?.length && e.changes.every((c) => !c.from) ? <span className="k-trail-made">{madeText(e.changes)}</span>
              : e.changes?.length ? <ul className="k-trail-changes">{e.changes.slice(0, 6).map((c, i) => <li key={i}>{changeText(c)}</li>)}
              {e.changes.length > 6 ? <li className="muted">+{e.changes.length - 6} more</li> : null}</ul> : <span className="muted">{e.note}</span>) },
          ]} />
          {d.entries.length >= 1000 ? <p className="muted small">The latest 1,000 - narrow the dates or search to see older ones.</p> : null}
        </section>) : <Empty icon="shield" title="Nothing in these dates" text="Every change to a job, an invoice or a bill shows here with who made it and when." />)}</Loaded>
    </>);
}
