/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// HR helpdesk (every product with Team): staff questions as a board - drag a ticket on (or open it and pick), take it,
// reply; filters for late, mine, unowned and each kind. Tickets live in task-service.
import { useState } from "react";
import { Board } from "../board/Board.jsx";
import { openPanel } from "../drawer.jsx";
import { Empty, KpiRow, PageHead, Pill } from "../kit.jsx";
import { Loaded, useLoad } from "../hooks.jsx";
import { api, run, state as shell } from "../shell.js";
import { STATES, filtered, when } from "./helpdesk.js";
import { Ticket } from "./Ticket.jsx";

const Card = ({ t, open }) => (
  <button type="button" className="k-ticketcard" onClick={() => open(t)}>
    <b>{t.subject}</b><small className="muted">{t.by_name || "Someone"} · {t.kind_label}</small>
    <small>{t.late ? <Pill tone="bad">Late</Pill> : <span className="muted">by {when(t.due_at)}</span>} {t.urgent ? <Pill tone="bad">Urgent</Pill> : null}
      {t.owner_name ? <span className="muted"> · {t.owner_name}</span> : null}</small>
  </button>);

export function Helpdesk() {
  const load = useLoad(() => api("/helpdesk"), []);
  const [filter, setFilter] = useState("");
  const me = shell?.me?.user_id || "";
  const open = (t) => openPanel({ title: t.subject, width: "min(620px, 96vw)" }, Ticket, { t, desk: true, done: load.reload });
  return (
    <Loaded state={load}>{(d) => {
      const list = filtered(d.tickets, filter, me), c = d.counts;
      const chips = [["", "All"], ["late", "Late"], ["unowned", "Nobody's"], ["mine", "Mine"], ...d.kinds.map((k) => [k.id, k.label])];
      return (
        <>
          <PageHead title="Helpdesk" icon="inbox" subtitle="Questions from your team - take one, reply, resolve." />
          <KpiRow items={[{ label: "Open", value: c.open, icon: "inbox" }, { label: "Late", value: c.late, icon: "clock", tone: c.late ? "bad" : "" },
            { label: "Nobody's yet", value: c.unowned, icon: "user", tone: c.unowned ? "warn" : "" }, { label: "Resolved", value: c.done, icon: "check" }]} />
          <div className="kit-chips">{chips.map(([v, label]) => (
            <button type="button" key={v || "all"} className={`kit-chip ${filter === v ? "on" : ""}`} aria-pressed={filter === v} onClick={() => setFilter(v)}>{label}</button>))}</div>
          {d.tickets.length ? <Board label="Tickets" columns={STATES} items={list} itemKey={(t) => t.id} columnOf={(t) => t.state}
            onMove={async (t, to) => { if (await run(() => api(`/helpdesk/${t.id}/move`, { method: "POST", body: { state: to } }))) load.reload(); }}
            card={(t) => <Card t={t} open={open} />} empty="Nothing here" />
            : <Empty icon="inbox" title="No questions yet" text="When someone asks HR from their My page, it lands here." />}
        </>
      );
    }}</Loaded>
  );
}
