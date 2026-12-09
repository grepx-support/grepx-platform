/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The script's code: CodeMirror (highlighting, brackets, search) once it has loaded, a plain text box until then.
// Ctrl / Cmd + Enter runs it, Ctrl / Cmd + S saves it.
import { useEffect, useState } from "react";

const openEngine = () => import("./editor-engine.js");

export function Editor({ value, onChange, onRun, onSave, load = openEngine }) {
  const [cm, setCm] = useState(null);
  useEffect(() => { let gone = false; load().then((m) => { if (!gone) setCm(m); }).catch(() => {}); return () => { gone = true; }; }, [load]);
  const keys = (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.key === "Enter") { e.preventDefault(); onRun?.(); } else if (e.key.toLowerCase() === "s") { e.preventDefault(); onSave?.(); }
  };
  return (
    <div className="sm-script-code" onKeyDown={keys}>
      {cm ? <cm.CodeMirror value={value} height="320px" extensions={[cm.javascript()]} onChange={onChange} basicSetup={{ foldGutter: false }} />
        : <textarea aria-label="Script code" value={value} spellCheck={false} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}
