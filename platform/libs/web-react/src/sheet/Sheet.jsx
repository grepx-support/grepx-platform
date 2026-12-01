/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Sheet: a list worked as a real spreadsheet inside the app - every product's lists can be shown this way. Formulas,
// filter and sort on any column, copy / paste with Excel, fill down, find and replace, freeze, undo, dropdowns for list
// columns, thousands of rows. Every change to an item's cell is saved to that item through the page's own onSave (the
// service checks it), a filled-in blank row is added through onAdd, a formula's result is saved as a value, and spare
// columns on the right are the user's own (formulas, notes - kept by item on this browser). Cells that could not be
// saved turn red and are listed under the sheet; click one to go to it.
//   <Sheet columns={[{ key, head, type: text|long|number|money|date|time|select, options, readOnly, width }]}
//     rows={list} rowKey={(r) => r.id} onSave={(row, key, value) => item?} onAdd={(values) => item} label="Jobs Dec 2026" />
// It opens once: a different set of rows (another month) is a new Sheet - give it a key.
import { useEffect, useRef, useState } from "react";
import { FIRST, workbook } from "./book.js";
import { loadOwn } from "./own.js";
import { SheetSync } from "./sync.js";

const openEngine = () => import("./engine.js");
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-");
const listsOf = (columns) => Object.fromEntries(columns.map((c, j) => [j, c]).filter(([, c]) => c.type === "select" && !c.readOnly)
  .map(([j, c]) => [j, (c.options || []).map((o) => String(o.label ?? o))]));
const noAdd = async () => { throw new Error("rows cannot be added here"); };

export function Sheet({ columns, rows, rowKey = (r) => r.id, onSave, onAdd, readOnly = false, label = "Sheet", load = openEngine }) {
  const box = useRef(null), book = useRef(null);
  const [state, setState] = useState("loading");
  const [marks, setMarks] = useState([]);
  useEffect(() => {
    let gone = false, off = () => {}, sync = null;
    load().then(({ openBook }) => {
      if (gone) return;
      const data = workbook({ id: `sheet-${slug(label)}`, name: label, columns, rows, rowKey, own: loadOwn(label) });
      book.current = openBook(box.current, data, { lists: listsOf(columns), first: FIRST });
      if (!readOnly && onSave) {
        sync = new SheetSync({ engine: book.current, columns, rows, rowKey, onSave, onAdd: onAdd || noAdd, name: label, onMarks: setMarks });
        off = book.current.on((id, params) => sync.changed(id, params), () => sync.calculated());
      }
      setState("ready");
    }).catch((err) => { if (!gone) setState(err?.message || "The sheet could not open"); });
    return () => { gone = true; off(); sync?.dispose(); book.current?.dispose(); book.current = null; };
  }, []);                                                                          // eslint-disable-line react-hooks/exhaustive-deps -- opens once (see above)

  const saving = marks.filter((m) => m.kind === "saving").length, bad = marks.filter((m) => m.kind !== "saving");
  return (
    <div className="sm-sheet">
      {state === "loading" ? <p className="sm-sheet-msg muted">Opening the sheet…</p> : state !== "ready" ? <p className="sm-sheet-msg">{state}</p> : null}
      <div ref={box} className="sm-sheet-book" role="application" aria-label={label} />
      <div className="sm-sheet-bar" aria-live="polite">
        <span className="muted">{readOnly ? "View only" : saving ? `Saving ${saving}…` : bad.length ? `${bad.length} not saved` : "All changes saved"}</span>
        {bad.slice(0, 20).map((m) => (
          <button key={`${m.row}:${m.col ?? ""}`} type="button" className={`sm-sheet-mark ${m.kind}`} onClick={() => book.current?.go(m.row - 1, Math.max(0, m.col ?? 0))}>
            Row {m.row}{m.head ? ` · ${m.head}` : ""}: {m.kind === "needs" ? `not added yet - ${m.text}` : m.text}
          </button>
        ))}
      </div>
    </div>
  );
}
