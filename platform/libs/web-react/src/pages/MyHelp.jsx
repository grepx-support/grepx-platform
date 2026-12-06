/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Ask HR (everyone's own page): pick what it is about, write it, follow the answer. Each request is answered by a
// time that depends on its kind; urgent ones sooner.
import { useState } from "react";
import { DataTable } from "../DataTable.jsx";
import { openPanel } from "../drawer.jsx";
import { Empty, Icon, PageHead, Pill } from "../kit.jsx";
import { Loaded, useLoad } from "../hooks.jsx";
import { api, run } from "../shell.js";
import { askBody, stateOf, when } from "./helpdesk.js";
import { Ticket } from "./Ticket.jsx";

function Ask({ kinds, done }) {
  const [f, setF] = useState({ kind: "", subject: "", text: "", urgent: false });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const body = askBody(f);
  const send = async () => { if (await run(() => api("/helpdesk/my", { method: "POST", body }), "Sent to HR")) { setF({ kind: "", subject: "", text: "", urgent: false }); done(); } };
  return (
    <section className="card k-section"><h2>Ask HR</h2>
      <div className="kit-chips">{kinds.map((k) => (
        <button type="button" key={k.id} className={`kit-chip ${f.kind === k.id ? "on" : ""}`} aria-pressed={f.kind === k.id} onClick={() => set("kind", k.id)}>{k.label}</button>))}</div>
      <input aria-label="Subject" placeholder="In a few words" value={f.subject} onChange={(e) => set("subject", e.target.value)} />
      <textarea aria-label="Details" rows={4} placeholder="What do you need?" value={f.text} onChange={(e) => set("text", e.target.value)} />
      <div className="row"><label className="small"><input type="checkbox" checked={f.urgent} onChange={(e) => set("urgent", e.target.checked)} /> Urgent</label>
        <button type="button" className="btn primary" disabled={!body} onClick={send}><Icon name="send" size={15} /> Send</button></div>
    </section>);
}

export function MyHelp() {
  const kinds = useLoad(() => api("/helpdesk/kinds"), []), mine = useLoad(() => api("/helpdesk/my"), []);
  const open = (t) => openPanel({ title: t.subject, width: "min(620px, 96vw)" }, Ticket, { t, done: mine.reload });
  return (
    <>
      <PageHead title="Ask HR" icon="message" subtitle="Questions about pay, leave, letters or anything else - and their answers." />
      <Loaded state={kinds}>{(k) => <Ask kinds={k} done={mine.reload} />}</Loaded>
      <Loaded state={mine}>{(list) => (
        <section className="card k-section"><h2>My requests</h2>
          {list.length ? <DataTable rows={list} onRow={open} columns={[
            { key: "subject", label: "Request", render: (t) => <b>{t.subject}</b> }, { key: "kind_label", label: "About" },
            { key: "at", label: "Asked", render: (t) => when(t.at) },
            { key: "state", label: "", render: (t) => <Pill tone={stateOf(t.state).tone}>{stateOf(t.state).label}</Pill> }]} />
            : <Empty icon="message" title="No requests yet" text="Ask above - the answer comes here, in the app and by email." />}
        </section>)}</Loaded>
    </>
  );
}
