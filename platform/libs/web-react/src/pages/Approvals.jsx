/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Approvals (every product): what waits for my yes or no, with what is asked line by line, and what I asked and how it
// went. Yes sends the held request on (approval-service); no needs a reason, which the asker is told.
import { useState } from "react";
import { DataTable } from "../DataTable.jsx";
import { Empty, Icon, KpiRow, PageHead, Pill } from "../kit.jsx";
import { Loaded, useLoad } from "../hooks.jsx";
import { api, run } from "../shell.js";
import { openFile } from "../download.js";

const STATE = { pending: ["Waiting", "warn"], approved: ["Approved", "good"], rejected: ["Not approved", "bad"], withdrawn: ["Withdrawn", ""] };
const when = (at) => String(at || "").slice(0, 16).replace("T", " ");
const API = "/api/v1";
/** amount is in cents (paise). */
export const amountOf = (a) => (a.amount == null ? "" : `${a.currency || ""} ${(a.amount / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`.trim());

/** The approval's link: a page of the app, or a file from the API (a receipt) opened signed in. */
function Open({ link }) {
  if (!link) return null;
  return link.startsWith(`${API}/`) ? <> · <button type="button" className="linkish" onClick={() => openFile(link.slice(API.length))}>Open file</button></>
    : <> · <a href={link}>Open</a></>;
}

function Waiting({ a, done }) {
  const [note, setNote] = useState("");
  const decide = async (approve) => { if (await run(() => api(`/approval-requests/${a.approval_id}/decide`, { method: "POST", body: { approve, note } }), approve ? "Approved" : "Sent back")) done(); };
  return (
    <section className="card k-approval">
      <h2>{a.title}{a.amount != null ? <span className="k-approval-amount"> {amountOf(a)}</span> : null}</h2>
      <p className="muted small">{a.by_name} · {when(a.at)}<Open link={a.link} /></p>
      {a.details?.length ? <dl className="k-approval-lines">{a.details.map((d, i) => <div key={i}><dt>{d.k}</dt><dd>{d.v}</dd></div>)}</dl> : null}
      <div className="row"><input aria-label="Note" placeholder="Note (needed to say no)" value={note} onChange={(e) => setNote(e.target.value)} />
        <button type="button" className="btn primary" onClick={() => decide(true)}><Icon name="check" size={15} /> Approve</button>
        <button type="button" className="btn" disabled={!note.trim()} onClick={() => decide(false)}>Not approved</button></div>
    </section>
  );
}

export function Approvals() {
  const load = useLoad(() => api("/approval-requests"), []);
  const withdraw = async (a) => { if (await run(() => api(`/approval-requests/${a.approval_id}/withdraw`, { method: "POST" }), "Withdrawn")) load.reload(); };
  return (
    <Loaded state={load}>{(d) => (
      <>
        <PageHead title="Approvals" icon="check" subtitle="Requests that wait for a yes or no - and the ones you asked." />
        <KpiRow items={[{ label: "Waiting for me", value: d.waiting.length, icon: "inbox", tone: d.waiting.length ? "warn" : "" },
          { label: "Asked by me, waiting", value: d.asked.filter((a) => a.state === "pending").length, icon: "outbox" }]} />
        {d.waiting.length ? d.waiting.map((a) => <Waiting key={a.approval_id} a={a} done={load.reload} />)
          : <Empty icon="check" title="Nothing waiting for you" text="When someone asks for something you may approve, it shows here and you get an email." />}
        {d.asked.length ? (
          <section className="card k-section"><h2>Asked by me</h2>
            <DataTable rows={d.asked} columns={[
              { key: "title", label: "What", render: (a) => <b>{a.title}</b> }, { key: "at", label: "When", render: (a) => when(a.at) },
              { key: "state", label: "", render: (a) => { const [t, tone] = STATE[a.state] || [a.state, ""]; return <><Pill tone={tone}>{t}</Pill>{a.note ? <small className="muted"> {a.note}</small> : null}</>; } },
              { key: "go", label: "", render: (a) => (a.state === "pending" ? <button type="button" className="btn small ghost" onClick={() => withdraw(a)}>Withdraw</button> : null) }]} />
          </section>) : null}
      </>
    )}</Loaded>
  );
}
