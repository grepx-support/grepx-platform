/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Which rows a grid shows and in what order: quick search over every shown column, a filter per column (values picked,
// a number / date range, or blanks only) and one sort. Pure and fast enough for 10,000s of rows (returns row indexes).
//   viewOf(rows, columns, { search, filters: { key: { values } | { min, max } | { blank: true } }, sort: { key, desc } })

export const optLabel = (o) => String(o?.label ?? o ?? "");
const optValue = (o) => (o && typeof o === "object" ? o.value : o);

/** What a cell reads as: a list column's label, everything else its value as text. */
export function labelOf(col, v) {
  if (v === null || v === undefined) return "";
  if (col.type === "select") { const o = (col.options || []).find((x) => String(optValue(x)) === String(v)); return o ? optLabel(o) : String(v); }
  return String(v);
}

export const valueOf = (row, col) => (col.get ? col.get(row) : row?.[col.key]);
const NUMERIC = new Set(["number", "money"]);
const blank = (v) => v === null || v === undefined || v === "";

function pass(col, v, f) {
  if (f.blank) return blank(v);
  if (f.values) return f.values.includes(labelOf(col, v));
  if (f.min !== undefined || f.max !== undefined) {
    if (blank(v)) return false;
    const x = NUMERIC.has(col.type) || col.numeric ? Number(v) : String(v);
    return (f.min === undefined || f.min === "" || x >= (NUMERIC.has(col.type) || col.numeric ? Number(f.min) : f.min))
      && (f.max === undefined || f.max === "" || x <= (NUMERIC.has(col.type) || col.numeric ? Number(f.max) : f.max));
  }
  return true;
}

function compare(col, a, b) {
  if (blank(a)) return blank(b) ? 0 : 1;
  if (blank(b)) return -1;
  if (NUMERIC.has(col.type) || col.numeric) return Number(a) - Number(b);
  return labelOf(col, a).localeCompare(labelOf(col, b), undefined, { numeric: true, sensitivity: "base" });
}

export function viewOf(rows, columns, { search = "", filters = {}, sort = null } = {}, get = valueOf) {
  const active = Object.entries(filters).map(([k, f]) => [columns.find((c) => c.key === k), f]).filter(([c]) => c);
  const words = String(search).toLowerCase().split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.draft) { out.push(i); continue; }                                     // rows being added stay in sight
    if (!active.every(([c, f]) => pass(c, get(r, c), f))) continue;
    if (words.length) {
      const text = columns.map((c) => labelOf(c, get(r, c))).join(" ").toLowerCase();
      if (!words.every((w) => text.includes(w))) continue;
    }
    out.push(i);
  }
  const by = sort && columns.find((c) => c.key === sort.key);
  if (by) {
    const drafts = out.filter((i) => rows[i].draft), kept = out.filter((i) => !rows[i].draft);
    kept.sort((i, j) => {                                       // blanks last in both directions; ties keep their order
      const a = get(rows[i], by), b = get(rows[j], by);
      if (blank(a) || blank(b)) return (blank(a) - blank(b)) || i - j;
      return (sort.desc ? -1 : 1) * compare(by, a, b) || i - j;
    });
    return [...kept, ...drafts];
  }
  return out;
}

/** A column's distinct labels (for its value filter), most common first, at most `limit`. */
export function distinct(rows, col, get = valueOf, limit = 500) {
  const n = new Map();
  for (const r of rows) { if (r.draft) continue; const l = labelOf(col, get(r, col)); n.set(l, (n.get(l) || 0) + 1); }
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([label, count]) => ({ label, count }));
}

/** A filter as words for its chip: "Driver: Tiger, Ali", "Sales Amt 100 - 500", "Remarks: blank". */
export function filterText(col, f) {
  if (f.blank) return `${col.head}: blank`;
  if (f.values) return `${col.head}: ${f.values.slice(0, 3).map((v) => v || "(blank)").join(", ")}${f.values.length > 3 ? ` +${f.values.length - 3}` : ""}`;
  return `${col.head} ${f.min ?? ""} - ${f.max ?? ""}`.trim();
}
