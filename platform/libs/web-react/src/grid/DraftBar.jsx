/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Rows being added (+ Row, Duplicate, a pasted block past the end, typing in the last line) are drafts: tinted, kept on
// this browser, sent to the service only on Save (Ctrl+S). This bar says how many wait and saves or discards them.
export function DraftBar({ count, saving, noun = "rows", onSave, onDiscard }) {
  if (!count) return null;
  const one = noun.replace(/s$/, "");
  return (
    <div className="gx-draft-bar" role="status">
      <span><b>{count}</b> new {count === 1 ? one : noun} not saved yet - fill them in (double-click a row number for the form), then Save.</span>
      <span className="gx-grow" />
      <button type="button" className="btn small" disabled={saving} onClick={() => { if (window.confirm(`Discard ${count} new ${count === 1 ? one : noun}?`)) onDiscard(); }}>Discard</button>
      <button type="button" className="btn small primary" disabled={saving} onClick={onSave} title="Ctrl+S">{saving ? "Saving…" : `Save ${count} new ${count === 1 ? one : noun}`}</button>
    </div>);
}
