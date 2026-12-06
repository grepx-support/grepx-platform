/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// One helpdesk ticket in a drawer: the conversation, a reply box; on the desk also take it and move it with a note
// (the note is what the asker is told).
import { useState } from "react";
import { Icon, Pill } from "../kit.jsx";
import { api, run } from "../shell.js";
import { STATES, stateOf, when } from "./helpdesk.js";

export function Ticket({ t, desk = false, done, drawer }) {
  const [text, setText] = useState("");
  const base = desk ? `/helpdesk/${t.id}` : `/helpdesk/my/${t.id}`;
  const finish = () => { done?.(); drawer?.close?.(); };
  const reply = async () => { if (await run(() => api(`${base}/reply`, { method: "POST", body: { text } }), "Sent")) finish(); };
  const move = async (state) => { if (await run(() => api(`${base}/move`, { method: "POST", body: { state, note: text } }), stateOf(state).label)) finish(); };
  const take = async () => { if (await run(() => api(`${base}/take`, { method: "POST" }), "It's yours")) finish(); };
  const s = stateOf(t.state);
  return (
    <div className="k-ticket">
      <p><Pill tone={s.tone}>{s.label}</Pill> {t.urgent ? <Pill tone="bad">Urgent</Pill> : null} {t.late ? <Pill tone="bad">Late</Pill> : null}
        <span className="muted small"> {t.kind_label} · answer by {when(t.due_at)}{t.owner_name ? ` · ${t.owner_name}` : ""}</span></p>
      <ol className="k-thread">{t.thread.map((m, i) => (
        <li key={i} className={m.by === t.by ? "asker" : "desk"}><small className="muted">{m.by_name || (m.by === t.by ? t.by_name : "HR")} · {when(m.at)}</small>
          <p>{m.text}</p></li>))}</ol>
      <textarea aria-label="Reply" rows={3} placeholder={desk ? "Reply, or a note for the move" : "Add a reply"} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="row">
        <button type="button" className="btn primary" disabled={!text.trim()} onClick={reply}><Icon name="send" size={15} /> Reply</button>
        {desk && !t.owner ? <button type="button" className="btn" onClick={take}>Take it</button> : null}
        {desk ? STATES.filter((x) => x.id !== t.state).map((x) => <button type="button" key={x.id} className="btn small" onClick={() => move(x.id)}>{x.label}</button>) : null}
      </div>
    </div>
  );
}
