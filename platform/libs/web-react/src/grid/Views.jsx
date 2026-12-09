/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The Views menu: the company's views (the admin saved them for everyone) and mine; open one, save the way the grid looks
// now under a name (for me, or - admin - for everyone), remove one.
import { useState } from "react";
import { Popover } from "./Popover.jsx";
import { nameOf } from "./views.js";

export function Views({ mine, shared, canShare, current, onOpen, onSave, onRemove }) {
  const [at, setAt] = useState(null), [name, setName] = useState(""), [everyone, setEveryone] = useState(false);
  const save = () => { const n = nameOf(name); if (n) { onSave(n, everyone); setName(""); } };
  const line = (v, who) => (
    <li key={`${who}:${v.name}`} className={current === `${who}:${v.name}` ? "on" : ""}>
      <button type="button" className="link" onClick={() => { onOpen(v, who); setAt(null); }}>{v.name}</button>
      {who === "mine" || canShare ? <button type="button" className="kit-iconbtn small" aria-label={`Remove the view ${v.name}`} onClick={() => onRemove(v.name, who)}>×</button> : null}
    </li>);
  return (
    <>
      <button type="button" className="btn small" aria-haspopup="dialog" onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); setAt({ x: b.left, y: b.bottom + 4 }); }}>
        Views{current ? `: ${current.split(":").slice(1).join(":")}` : ""}</button>
      {at ? <Popover at={at} onClose={() => setAt(null)} label="Views" width={320}>
        <b className="gx-pop-title">Views</b>
        {shared.length ? <><small className="muted">For everyone</small><ul className="gx-views">{shared.map((v) => line(v, "shared"))}</ul></> : null}
        {mine.length ? <><small className="muted">Mine</small><ul className="gx-views">{mine.map((v) => line(v, "mine"))}</ul></> : null}
        {!shared.length && !mine.length ? <p className="muted">No views yet: set the grid up (chips, filters, group, columns) and save it here.</p> : null}
        <div className="gx-pop-sec">
          <label>Save the grid as it is now<input value={name} maxLength={40} placeholder="e.g. Unassigned tomorrow" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); }} /></label>
          {canShare ? <label className="gx-pop-row"><input type="checkbox" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} /> For everyone</label> : null}
          <button type="button" className="btn small primary" disabled={!nameOf(name)} onClick={save}>Save view</button>
        </div>
      </Popover> : null}
    </>);
}
