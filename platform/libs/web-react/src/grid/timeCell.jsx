/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A time cell for the grid engine: shows 09:30; editing opens a box that suggests times as you type (times.js) - "9"
// lists 09:00 ... 09:45 and 21:00 ..., "930" or "9:30pm" is that time; arrows, Enter or Tab pick, Escape leaves it.
// Typed / pasted text that is not offered is still read (cells.js), so 0930 and 9.30 always work.
import { useState } from "react";
import { GridCellKind, drawTextCell } from "@glideapps/glide-data-grid";
import { parseTime } from "./cells.js";
import { suggest } from "./times.js";
import { TimeList } from "./TimeList.jsx";

const KIND = "grepx-time";

function Picker({ value, onFinishedEditing, initialValue }) {
  const around = value.data.value || "";
  const [q, setQ] = useState(initialValue || ""), [at, setAt] = useState(0);
  const list = suggest(q, around);
  const pick = (t, move = [0, 1]) => onFinishedEditing({ ...value, data: { ...value.data, value: t }, copyData: t }, move);
  const key = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min(list.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
    else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      const typed = parseTime(q);
      const t = q && typed && !list.length ? typed : list[at] || typed;
      if (t) pick(t, e.key === "Tab" ? [1, 0] : [0, 1]); else onFinishedEditing(undefined);
    } else if (e.key === "Escape") { e.preventDefault(); onFinishedEditing(undefined); }
  };
  return (
    <div className="gx-pick gx-timepick">
      <input autoFocus value={q} placeholder={around || "e.g. 930, 9:30 pm"} onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={key} aria-label="Time" />
      <TimeList q={q} around={around} at={at} onPick={(t) => pick(t)} onHover={setAt} />
    </div>);
}

export const timeRenderer = {
  kind: GridCellKind.Custom,
  isMatch: (cell) => cell.data?.kind === KIND,
  draw: (args, cell) => { drawTextCell(args, cell.data.value || "", cell.contentAlign); },
  provideEditor: () => ({ editor: Picker, disablePadding: true, disableStyling: true }),
  onPaste: (val, data) => ({ ...data, value: val }),
  onDelete: (cell) => ({ ...cell, data: { ...cell.data, value: "" } }),
};

export const timeCell = (value, extra = {}) =>
  ({ kind: GridCellKind.Custom, data: { kind: KIND, value: value || "" }, copyData: value || "", allowOverlay: true, readonly: false, ...extra });
