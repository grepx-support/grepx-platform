/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Writing your own indicator or strategy: start from a ready one, edit, run it on the chart (a strategy also backtests),
// save it for the team. A script is JavaScript with the chart's helpers (plot, input, marker, ta.*, strategy.*), run in
// a locked-down worker (client.js). `library` is where the product keeps saved scripts: {list, save, remove}; `community`
// is the cross-organisation library: {list, get, publish, like} - both optional.
import { useEffect, useState } from "react";
import { TEMPLATES } from "./templates.js";
import { Editor } from "./Editor.jsx";
import { CommunityList } from "./CommunityList.jsx";

export function ScriptPanel({ library = null, community = null, error = null, onRun, onClose, editorLoad }) {
  const [saved, setSaved] = useState([]);
  const [cur, setCur] = useState({ name: TEMPLATES[0].name, code: TEMPLATES[0].code });
  const [note, setNote] = useState("");
  const refresh = () => library?.list().then(setSaved).catch(() => setSaved([]));
  useEffect(() => { refresh(); }, [library]);                                     // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    if (!library) return;
    try { const s = await library.save(cur); setCur({ ...cur, id: s.id }); setNote("Saved for the team"); refresh(); } catch (err) { setNote(err?.message || "Not saved"); }
  };
  const publish = async () => {
    try { await community.publish({ name: cur.name, code: cur.code, description: cur.description || "" }); setNote("Published to the community"); } catch (err) { setNote(err?.message || "Not published"); }
  };
  const remove = async () => { if (!cur.id) return; await library.remove(cur.id); setCur({ name: TEMPLATES[0].name, code: TEMPLATES[0].code }); refresh(); };
  return (
    <section className="sm-script" aria-label="Scripts">
      <aside>
        <label>Start from<select value="" onChange={(e) => { const t = TEMPLATES[Number(e.target.value)]; if (t) setCur({ name: t.name, code: t.code }); }}>
          <option value="">Pick a ready one…</option>{TEMPLATES.map((t, i) => <option key={i} value={i}>{t.name}</option>)}</select></label>
        {library ? <><h4>Saved by the team</h4>{saved.length ? saved.map((s) => (
          <button key={s.id} type="button" className={s.id === cur.id ? "on" : ""} onClick={() => setCur({ id: s.id, name: s.name, code: s.code })}>{s.name}</button>))
          : <p className="small muted">None yet.</p>}</> : null}
        {community ? <CommunityList community={community} onOpen={(x) => setCur({ name: x.name, code: x.code, description: x.description })} /> : null}
      </aside>
      <div className="sm-script-main">
        <div className="row"><input aria-label="Script name" value={cur.name} onChange={(e) => setCur({ ...cur, name: e.target.value })} />
          <button type="button" className="btn small primary" onClick={() => onRun(cur)}>Run on chart</button>
          {library ? <button type="button" className="btn small" onClick={save}>Save</button> : null}
          {library && cur.id ? <button type="button" className="btn small" onClick={remove}>Delete</button> : null}
          {community ? <button type="button" className="btn small" onClick={publish}>Publish to community</button> : null}
          <button type="button" className="btn small" onClick={onClose}>Close</button><span className="small muted">{note}</span></div>
        <Editor value={cur.code} onChange={(code) => setCur({ ...cur, code })} onRun={() => onRun(cur)} onSave={save} load={editorLoad} />
        {error ? <pre className="sm-script-err">{error.line ? `Line ${error.line}: ` : ""}{error.message}{error.logs?.length ? `\n${error.logs.join("\n")}` : ""}</pre> : null}
      </div>
    </section>
  );
}
