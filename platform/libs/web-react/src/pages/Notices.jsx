/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Notices (every product with Team): write once to everyone, departments, sites or picked people, on the channels
// chosen; the list below is what was sent and how delivery went (notification-service's log).
import { useState } from "react";
import { DataTable } from "../DataTable.jsx";
import { Empty, Icon, PageHead, Pill } from "../kit.jsx";
import { Loaded, useLoad } from "../hooks.jsx";
import { api, run } from "../shell.js";
import { CHANNELS, SCOPES, body, reach, toggle } from "./notices.js";

const when = (at) => String(at || "").slice(0, 16).replace("T", " ");
const Chips = ({ list, on, flip }) => (
  <div className="kit-chips">{list.map(([v, label]) => (
    <button type="button" key={v} className={`kit-chip ${on.includes(v) ? "on" : ""}`} aria-pressed={on.includes(v)} onClick={() => flip(v)}>{label}</button>))}</div>);

function Compose({ d, sent }) {
  const [f, setF] = useState({ scope: "all", chosen: [], subject: "", text: "", channels: ["email", "app"] });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const options = { departments: d.departments.map((x) => [x, x]), sites: d.sites.map((s) => [s.id, s.name]),
    employee_ids: d.people.map((p) => [p.id, p.name]) }[f.scope] || [];
  const count = reach(d.people, f.scope, f.chosen).length, ready = body(f);
  const send = async () => { if (await run(() => api("/notices", { method: "POST", body: ready }), `Sent to ${count}`)) { set("text", ""); set("subject", ""); sent(); } };
  return (
    <section className="card k-section">
      <h2>New notice</h2>
      <label className="small muted">To</label>
      <div className="kit-seg" role="radiogroup">{SCOPES.map(([v, label]) => (
        <button type="button" key={v} role="radio" aria-checked={f.scope === v} className={f.scope === v ? "on" : ""}
          onClick={() => setF((x) => ({ ...x, scope: v, chosen: [] }))}>{label}</button>))}</div>
      {f.scope !== "all" ? <Chips list={options} on={f.chosen} flip={(v) => set("chosen", toggle(f.chosen, v))} /> : null}
      <input aria-label="Subject" placeholder="Subject" value={f.subject} onChange={(e) => set("subject", e.target.value)} />
      <textarea aria-label="Message" rows={5} placeholder="Write the message - each person is greeted by first name" value={f.text}
        onChange={(e) => set("text", e.target.value)} />
      <label className="small muted">Send by</label>
      <Chips list={CHANNELS} on={f.channels} flip={(v) => set("channels", toggle(f.channels, v))} />
      <div className="row"><span className="muted">{count} {count === 1 ? "person" : "people"}</span>
        <button type="button" className="btn primary" disabled={!ready || !count} onClick={send}><Icon name="send" size={15} /> Send</button></div>
    </section>
  );
}

export function Notices() {
  const load = useLoad(() => api("/notices"), []);
  return (
    <Loaded state={load}>{(d) => (
      <>
        <PageHead title="Notices" icon="message" subtitle="Tell your team something - everyone, a department, a site or a few people." />
        <Compose d={d} sent={load.reload} />
        <section className="card k-section"><h2>Sent</h2>
          {d.sent.length ? <DataTable rows={d.sent} columns={[
            { key: "subject", label: "Notice", render: (n) => <b>{n.subject || "(no subject)"}</b> }, { key: "at", label: "When", render: (n) => when(n.at) },
            { key: "people", label: "People" }, { key: "channels", label: "By", render: (n) => n.channels.join(", ") },
            { key: "failed", label: "", render: (n) => (n.failed ? <Pill tone="bad">{n.failed} failed</Pill> : <Pill tone="good">Delivered</Pill>) }]} />
            : <Empty icon="message" title="No notices yet" text="What you send shows here with how delivery went." />}
        </section>
      </>
    )}</Loaded>
  );
}
