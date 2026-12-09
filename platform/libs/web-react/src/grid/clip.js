/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Copy, cut and duplicate for the grid's menu, pure: cells as Excel takes them (tabs between cells, a line per row, values
// as the grid shows them - pasted back they read the same), what cutting clears, a row's values for a copy of it.
import { display } from "./cells.js";
import { editableCol } from "./selection.js";

/** rows x cols -> the text Excel pastes. */
export const asText = (rows, cols, get) => rows.map((r) => cols.map((c) => String(display(c, get(r, c)) ?? "").replace(/[\t\n\r]+/g, " ")).join("\t")).join("\n");

/** The cells a cut clears: editable rows and columns only. */
export const toClear = (rows, cols) => rows.filter((r) => !r.readOnly && !r.draft).flatMap((r) => cols.filter(editableCol).map((c) => ({ row: r, col: c })));

/** A row's values for a new row like it: its editable columns that hold something. */
export function copyOf(row, cols, get) {
  const out = {};
  for (const c of cols) { const v = get(row, c); if (editableCol(c) && v !== "" && v !== null && v !== undefined) out[c.key] = v; }
  return out;
}
