/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The workbook page (every product, grepx_bff.workbook): all the company's data as one Excel file - everything, or
// only what changed since the last export - to use offline; a file brought back is shown change by change and applied
// only when an admin (not the one who uploaded) approves. Saved copies (the nightly ones too) to download again.
import { useState } from "react";
import { DataTable } from "../DataTable.jsx";
import { download } from "../download.js";
import { Empty, PageHead, Pill } from "../kit.jsx";
import { Loaded, useLoad } from "../hooks.jsx";
import { api, toast } from "../shell.js";
import { ImportView, stateOf } from "../workbook/ImportView.jsx";

const when = (at) => (at ? new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "");
const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`);
const words = (t = {}) => [["added", "new"], ["changed", "changed"], ["deleted", "to delete"], ["errors", "not taken"], ["clashes", "clashes"]]
  .filter(([k]) => t[k]).map(([k, w]) => `${t[k]} ${w}`).join(", ") || "no changes";
const totalOf = (summary = {}) => Object.values(summary).reduce((a, s) => { Object.entries(s).forEach(([k, v]) => { a[k] = (a[k] || 0) + v; }); return a; }, {});

function readFile(file) {
  return new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = bad; r.readAsDataURL(file); });
}

export function Workbook({ q = {} }) {
  const load = useLoad(() => api("/workbook"), []);
  const [open, setOpen] = useState(q.import || "");
  const [busy, setBusy] = useState("");
  const shown = useLoad(() => (open ? api(`/workbook/imports/${open}`) : Promise.resolve(null)), [open]);

  const exportNow = async (changes) => {
    setBusy(changes ? "changes" : "all");
    await download(`/workbook/export${changes ? "?changes=1" : ""}`, "workbook.xlsx", "Could not make the workbook");
    setBusy(""); load.reload();
  };
  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy("upload");
    try {
      const rec = await api("/workbook/import", { method: "POST", body: { name: file.name, data: await readFile(file) } });
      toast(rec.state === "waiting" ? "Sent for approval - nothing changes until an admin says yes" : "No changes found in this file");
      setOpen(rec.import_id); load.reload();
    } catch (err) {
      toast(err.message || "Could not read this file");
    } finally { setBusy(""); }
  };
  const decide = async (rec, approve) => {
    try {
      await api(`/approval-requests/${rec.approval_id}/decide`, { method: "POST", body: { approve } });
      toast(approve ? "Approved - the changes are applied" : "Turned down"); shown.reload(); load.reload();
    } catch (err) { toast(err.message || "Could not decide"); }
  };

  return (
    <>
      <PageHead title="Workbook" icon="file" subtitle="All your data as one Excel file - use it offline, bring changes back; an admin approves them first." />
      <Loaded state={load}>{(d) => (
        <>
          <section className="card k-section wb-actions">
            <button className="btn primary" disabled={!!busy} onClick={() => exportNow(false)}>{busy === "all" ? "Making…" : "Export everything"}</button>
            <button className="btn" disabled={!!busy || !d.exports.length} onClick={() => exportNow(true)}
              title="Only the rows new or changed since the last export">{busy === "changes" ? "Making…" : "Export changes since last"}</button>
            <label className={`btn${busy ? " disabled" : ""}`}>{busy === "upload" ? "Reading…" : "Upload an edited workbook"}
              <input type="file" accept=".xlsx" hidden disabled={!!busy} onChange={upload} /></label>
            <p className="muted small">Sheets: {d.sheets.map((s) => `${s.name}${s.read_only ? " (read only)" : ""}`).join(", ")}.
              A row missing from the file is never deleted - put Yes in Delete? to delete one.</p>
          </section>
          {open ? (
            <section className="card k-section">
              <Loaded state={shown}>{(rec) => (rec ? (
                <>
                  <p><button className="btn small" onClick={() => setOpen("")}>Back</button></p>
                  <ImportView rec={rec} />
                  {rec.state === "waiting" && d.can_approve ? (
                    <p className="wb-decide"><button className="btn primary" onClick={() => decide(rec, true)}>Approve and apply</button>
                      <button className="btn" onClick={() => decide(rec, false)}>Turn down</button>
                      <span className="muted small"> The one who uploaded cannot approve it.</span></p>) : null}
                </>) : null)}</Loaded>
            </section>) : null}
          <section className="card k-section">
            <h2>Imports</h2>
            {d.imports.length ? <DataTable rows={d.imports} onRow={(r) => setOpen(r.import_id)} columns={[
              { key: "at", label: "When", render: (r) => when(r.at) },
              { key: "by_name", label: "Who" },
              { key: "file", label: "File" },
              { key: "summary", label: "Changes", render: (r) => words(totalOf(r.summary)) },
              { key: "state", label: "State", render: (r) => { const [l, t] = stateOf(r.state); return <Pill tone={t}>{l}</Pill>; } },
            ]} /> : <Empty icon="file" title="No imports yet" text="Export, edit the file in Excel, upload it here." />}
          </section>
          <section className="card k-section">
            <h2>Saved copies</h2>
            {d.exports.length ? <DataTable rows={d.exports} filter={false} onRow={(r) => download(`/workbook/exports/${r.name}`, r.name)} columns={[
              { key: "at", label: "When", render: (r) => when(r.at) },
              { key: "kind", label: "What", render: (r) => (r.kind === "changes" ? "Changes since the one before" : "Everything") },
              { key: "rows", label: "Rows" }, { key: "by_name", label: "By" }, { key: "size", label: "Size", render: (r) => size(r.size) },
            ]} /> : <p className="muted">Each export is kept here (the latest 14); download one again any time.</p>}
          </section>
        </>)}</Loaded>
    </>);
}
