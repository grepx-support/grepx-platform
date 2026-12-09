/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Scripts other organisations published: search, open one into the editor (read its code before trading on it - it runs
// in the locked-down worker like any script), like it. `community` is the product's port: {list(q), get(id), like(id)}.
import { useEffect, useState } from "react";

export function CommunityList({ community, onOpen }) {
  const [q, setQ] = useState(""), [list, setList] = useState([]);
  useEffect(() => {
    let gone = false;
    const t = setTimeout(() => community.list(q).then((l) => !gone && setList(l)).catch(() => !gone && setList([])), 250);
    return () => { gone = true; clearTimeout(t); };
  }, [community, q]);
  const like = async (s) => { const r = await community.like(s.script_id); setList((l) => l.map((x) => (x.script_id === s.script_id ? { ...x, likes: r.likes } : x))); };
  return (
    <>
      <h4>Community</h4>
      <input aria-label="Search the community" placeholder="Search scripts…" value={q} onChange={(e) => setQ(e.target.value)} />
      {list.length ? list.map((s) => (
        <span key={s.script_id} className="sm-community">
          <button type="button" title={s.description} onClick={async () => onOpen(await community.get(s.script_id))}>{s.name}<small className="muted"> · {s.by || "?"}{s.kind === "strategy" ? " · strategy" : ""}</small></button>
          <button type="button" aria-label={`Like ${s.name}`} onClick={() => like(s)}>♥ {s.likes}</button>
        </span>)) : <p className="small muted">Nothing published yet.</p>}
    </>
  );
}
