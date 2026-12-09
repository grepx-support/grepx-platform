/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// My expenses (everyone's own page, every product with payroll): claim what you spent for work with the receipt
// (dropped, picked or a phone photo); it waits in the Approvals inbox; a yes pays it with the next payslip, not taxed.
// uploadPath: the product's own files route for the signed-in person's receipts.
import { useState } from "react";
import { DataTable } from "../DataTable.jsx";
import { Empty, Icon, PageHead, Pill } from "../kit.jsx";
import { Loaded, useLoad } from "../hooks.jsx";
import { api, run } from "../shell.js";
import { amountOf } from "./Approvals.jsx";
import { claimBody, newRef, receiptRef, stateOf } from "./expenses.js";

const asDataUrl = (file) => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = fail; r.readAsDataURL(file); });
const today = () => new Date().toISOString().slice(0, 10);
const EMPTY = { category: "", date: "", what: "", amount: "" };

function Receipt({ file, pick }) {
  const [over, setOver] = useState(false);
  return (
    <label className={`k-drop ${over ? "over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0] || null); }}>
      <input type="file" accept="image/*,application/pdf" capture="environment" onChange={(e) => pick(e.target.files[0] || null)} />
      <Icon name="paperclip" size={16} /> {file ? file.name : "Drop the receipt here, or tap to take a photo"}
    </label>);
}

function Claim({ me, uploadPath, done }) {
  const [f, setF] = useState({ ...EMPTY, date: today() }), [file, setFile] = useState(null);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const ready = claimBody(f, "x");
  const send = async () => {
    const ref = newRef();
    const sent = await run(async () => {
      const receipt = file ? await api(uploadPath, { method: "POST", body: { ref: receiptRef(ref, me.employee_id), name: file.name, data: await asDataUrl(file) } }) : null;
      return api("/my/expenses", { method: "POST", body: claimBody(f, ref, receipt?.id || "") });
    }, "Sent for approval");
    if (sent) { setF({ ...EMPTY, date: today() }); setFile(null); done(); }
  };
  return (
    <section className="card k-section"><h2>Claim an expense</h2>
      <div className="kit-chips">{me.categories.map((c) => (
        <button type="button" key={c.id} className={`kit-chip ${f.category === c.id ? "on" : ""}`} aria-pressed={f.category === c.id} onClick={() => set("category", c.id)}>{c.label}</button>))}</div>
      <div className="row">
        <label>Spent on<input type="date" max={today()} value={f.date} onChange={(e) => set("date", e.target.value)} /></label>
        <label>Amount{me.currency ? ` (${me.currency})` : ""}<input type="number" min="0.01" step="0.01" inputMode="decimal" value={f.amount} onChange={(e) => set("amount", e.target.value)} /></label>
      </div>
      <label>What for<input placeholder="Taxi to the client, lunch with the team ..." value={f.what} onChange={(e) => set("what", e.target.value)} /></label>
      <Receipt file={file} pick={setFile} />
      <div className="row"><span className="muted small">Approved claims are paid with your next payslip, not taxed.</span>
        <button type="button" className="btn primary" disabled={!ready} onClick={send}><Icon name="send" size={15} /> Send for approval</button></div>
    </section>);
}

export function MyExpenses({ uploadPath = "/my/attachments" }) {
  const load = useLoad(() => api("/my/expenses"), []);
  const withdraw = async (c) => { if (await run(() => api(`/approval-requests/${c.approval_id}/withdraw`, { method: "POST" }), "Withdrawn")) load.reload(); };
  return (
    <>
      <PageHead title="My expenses" icon="receipt" subtitle="Claim what you spent for work - approved claims come with your next payslip." />
      <Loaded state={load}>{(me) => (
        <>
          <Claim me={me} uploadPath={uploadPath} done={load.reload} />
          <section className="card k-section"><h2>My claims</h2>
            {me.claims.length ? <DataTable rows={me.claims} columns={[
              { key: "title", label: "Claim", render: (c) => <b>{c.details?.find((d) => d.k === "What for")?.v || c.title}</b> },
              { key: "amount", label: "Amount", render: (c) => amountOf(c) },
              { key: "spent", label: "Spent on", render: (c) => c.details?.find((d) => d.k === "Spent on")?.v || "" },
              { key: "state", label: "", render: (c) => <><Pill tone={stateOf(c.state).tone}>{stateOf(c.state).label}</Pill>{c.note ? <small className="muted"> {c.note}</small> : null}</> },
              { key: "go", label: "", render: (c) => (c.state === "pending" ? <button type="button" className="btn small ghost" onClick={() => withdraw(c)}>Withdraw</button> : null) }]} />
              : <Empty icon="receipt" title="No claims yet" text="Claim above - you'll see here when it is approved and paid." />}
          </section>
        </>)}</Loaded>
    </>
  );
}
