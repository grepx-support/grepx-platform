/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// My team's leave (a team lead's own page, every product with Leave): requests from the people who report to me -
// approve, or say no with a reason - and who of them is away in the next 30 days.
import { useState } from "react";
import { DataTable } from "../DataTable.jsx";
import { Empty, Icon, KpiRow, PageHead } from "../kit.jsx";
import { Loaded, useLoad } from "../hooks.jsx";
import { api, run } from "../shell.js";

const span = (l) => (l.first === l.last ? l.first : `${l.first} - ${l.last}`);
const who = (l) => l.employee_name || l.name || l.employee_id;

function Request({ l, done }) {
  const [note, setNote] = useState("");
  const decide = async (approve) => { if (await run(() => api(`/leave/reports/${l.leave_id}/decide`, { method: "POST", body: { approve, note } }), approve ? "Approved" : "Declined")) done(); };
  return (
    <section className="card k-approval">
      <h2>{who(l)} · {l.type_name}</h2>
      <p className="muted small">{span(l)} · {l.days} day{Number(l.days) === 1 ? "" : "s"}{l.note ? ` · "${l.note}"` : ""}</p>
      <div className="row"><input aria-label="Note" placeholder="Note (needed to decline)" value={note} onChange={(e) => setNote(e.target.value)} />
        <button type="button" className="btn primary" onClick={() => decide(true)}><Icon name="check" size={15} /> Approve</button>
        <button type="button" className="btn" disabled={!note.trim()} onClick={() => decide(false)}>Decline</button></div>
    </section>);
}

export function TeamLeave() {
  const load = useLoad(() => api("/leave/reports"), []);
  return (
    <Loaded state={load}>{(d) => (
      <>
        <PageHead title="My team's leave" icon="calendar" subtitle="Leave requests from the people who report to you, and who is away soon." />
        {!d.reports ? <Empty icon="users" title="Nobody reports to you" text="When HR sets you as someone's manager (Org chart), their leave requests come here." /> : (
          <>
            <KpiRow items={[{ label: "People", value: d.reports, icon: "users" }, { label: "Waiting for you", value: d.pending.length, icon: "inbox", tone: d.pending.length ? "warn" : "" },
              { label: "Away in 30 days", value: d.away.length, icon: "calendar" }]} />
            {d.pending.map((l) => <Request key={l.leave_id} l={l} done={load.reload} />)}
            <section className="card k-section"><h2>Away soon</h2>
              {d.away.length ? <DataTable rows={d.away} filter={false} columns={[{ key: "employee_name", label: "Who", render: (l) => <b>{who(l)}</b> },
                { key: "type_name", label: "Leave" }, { key: "first", label: "When", render: span }, { key: "days", label: "Days" }]} />
                : <Empty icon="calendar" title="Everyone is in" />}
            </section>
          </>)}
      </>
    )}</Loaded>
  );
}
