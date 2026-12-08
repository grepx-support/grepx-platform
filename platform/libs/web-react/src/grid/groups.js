/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Group by, pure: the rows a grid shows under a heading line per value of one column ("Mon 07 Dec - 512 jobs"), in the
// rows' own order, a heading folded to hide its rows. A line is a row index (number) or a heading object
// {group, label, count, folded}. Rows being added stay at the end, outside any group.
import { display } from "./cells.js";

const blank = (v) => v === null || v === undefined || v === "";

export function grouped(rows, view, col, get, folded = new Set(), sum = null) {
  if (!col) return view;
  const order = [], members = new Map(), drafts = [];
  for (const i of view) {
    const r = rows[i];
    if (r.draft) { drafts.push(i); continue; }
    const v = get(r, col), key = blank(v) ? "" : String(v);
    if (!members.has(key)) { members.set(key, { label: blank(v) ? `(no ${col.head})` : display(col, v), rows: [] }); order.push(key); }
    members.get(key).rows.push(i);
  }
  const out = [];
  for (const key of order) {
    const g = members.get(key), shut = folded.has(key);
    out.push({ group: key, label: g.label, count: g.rows.length, folded: shut, note: sum ? sum(g.rows.map((i) => rows[i])) : "" });
    if (!shut) out.push(...g.rows);
  }
  return [...out, ...drafts];
}

export const isHead = (line) => typeof line === "object" && line !== null;
