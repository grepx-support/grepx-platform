/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A list cell for the grid engine: shows the chosen label with a small arrow; editing opens a search-as-you-type list
// (arrows, Enter, click; Escape leaves it as it was). Typed / pasted text is matched to the list by the grid (cells.js).
import { useMemo, useState } from "react";
import { GridCellKind, drawTextCell } from "@glideapps/glide-data-grid";
import { optLabel } from "./view.js";

const KIND = "grepx-select";
const MAX = 200;

function Picker({ value, onFinishedEditing, initialValue }) {
  const opts = value.data.options;
  const [q, setQ] = useState(initialValue || "");
  const [at, setAt] = useState(0);
  const shown = useMemo(() => {
    const low = q.toLowerCase();
    return [{ value: "", label: "(blank)" }, ...opts.map((o) => ({ value: o?.value ?? o, label: optLabel(o) }))]
      .filter((o) => !low || o.label.toLowerCase().includes(low)).slice(0, MAX);
  }, [q, opts]);
  const pick = (o, move = [0, 1]) => onFinishedEditing({ ...value, data: { ...value.data, value: o.value, label: o.value === "" ? "" : o.label }, copyData: o.label }, move);
  const key = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min(shown.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
    else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); if (shown[at]) pick(shown[at], e.key === "Tab" ? [1, 0] : [0, 1]); }
    else if (e.key === "Escape") { e.preventDefault(); onFinishedEditing(undefined); }
  };
  return (
    <div className="gx-pick">
      <input autoFocus value={q} placeholder="Search…" onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={key} aria-label="Search the list" />
      <ul role="listbox">{shown.map((o, i) => (
        <li key={`${o.value}`} role="option" aria-selected={i === at} className={i === at ? "on" : o.value === "" ? "muted" : ""}
          onMouseDown={(e) => { e.preventDefault(); pick(o); }} onMouseEnter={() => setAt(i)}>{o.label}</li>))}</ul>
    </div>
  );
}

export const selectRenderer = {
  kind: GridCellKind.Custom,
  isMatch: (cell) => cell.data?.kind === KIND,
  draw: (args, cell) => {
    const room = cell.readonly ? args.rect : { ...args.rect, width: Math.max(0, args.rect.width - 18) };   // the label stops before the arrow
    args.ctx.save();
    args.ctx.beginPath(); args.ctx.rect(room.x, room.y, room.width, room.height); args.ctx.clip();
    drawTextCell({ ...args, rect: room }, cell.data.label || "", cell.contentAlign);
    args.ctx.restore();
    if (!cell.readonly) {
      const { ctx, rect, theme } = args;
      ctx.fillStyle = theme.textLight;
      ctx.beginPath();
      const x = rect.x + rect.width - 12, y = rect.y + rect.height / 2;
      ctx.moveTo(x - 4, y - 2); ctx.lineTo(x + 4, y - 2); ctx.lineTo(x, y + 3); ctx.fill();
    }
  },
  provideEditor: () => ({ editor: Picker, disablePadding: true, disableStyling: true }),
  onPaste: (val, data) => ({ ...data, value: val, label: val, pasted: true }),
  onDelete: (cell) => ({ ...cell, data: { ...cell.data, value: "", label: "" } }),
};

export const selectCell = (value, label, options, extra = {}) =>
  ({ kind: GridCellKind.Custom, data: { kind: KIND, value, label, options }, copyData: label, allowOverlay: true, readonly: false, ...extra });
