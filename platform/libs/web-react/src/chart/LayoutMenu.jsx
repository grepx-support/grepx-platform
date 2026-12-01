/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Chart layouts: save what this chart shows (its indicators and scripts) under a name for the team, put a saved one on
// any instrument's chart in one click. `layouts` is the product's port: {list, save, remove}.
import { useEffect, useState } from "react";

export function LayoutMenu({ layouts, items, onApply }) {
  const [list, setList] = useState([]), [name, setName] = useState(""), [note, setNote] = useState("");
  const refresh = () => layouts.list().then(setList).catch(() => setList([]));
  useEffect(() => { refresh(); }, [layouts]);                                       // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    if (!name.trim()) return;
    try { await layouts.save({ name: name.trim(), items }); setNote("Saved for the team"); setName(""); refresh(); } catch (err) { setNote(err?.message || "Not saved"); }
  };
  return (
    <div className="sm-layouts" role="group" aria-label="Layouts">
      <select value="" aria-label="Put a saved layout on this chart" onChange={(e) => { const l = list.find((x) => x.id === e.target.value); if (l) onApply(l.items); }}>
        <option value="">Layouts…</option>{list.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.items.length})</option>)}</select>
      <input value={name} placeholder="Save this chart as…" aria-label="Layout name" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
      <button type="button" className="btn small" disabled={!name.trim()} onClick={save}>Save layout</button><span className="small muted">{note}</span>
    </div>
  );
}
