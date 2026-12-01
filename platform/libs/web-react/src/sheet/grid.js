/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A cell's value both ways, pure and tested: what a typed value becomes for a column type (dates as Singapore and India
// write them, times like 0930, money with commas, a list's label -> its value) and what a stored value shows as.

export const TYPES = ["text", "number", "money", "date", "time", "select", "long"];

/** A typed value for a column -> {value} or {error}. Empty stays "" (clears the cell). */
export function coerce(raw, col) {
  const t = String(raw ?? "").trim();
  if (t === "" || !col.type || col.type === "text" || col.type === "long") return { value: t };
  if (col.type === "number" || col.type === "money") {
    const n = Number(t.replace(/[,$\s]/g, ""));
    return Number.isFinite(n) ? { value: n } : { error: `${col.head}: a number` };
  }
  if (col.type === "date") {
    let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return { value: `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` };
    m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);                        // day / month / year, as Singapore and India write it
    return m ? { value: `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` } : { error: `${col.head}: a date (31/12/2026)` };
  }
  if (col.type === "time") {
    const m = t.replace(/[.\s]/g, ":").match(/^(\d{1,2}):?(\d{2})$/);
    return m && +m[1] < 24 && +m[2] < 60 ? { value: `${m[1].padStart(2, "0")}:${m[2]}` } : { error: `${col.head}: a time (0930 or 09:30)` };
  }
  if (col.type === "select") {
    const hit = (col.options || []).find((o) => String(o.label ?? o).toLowerCase() === t.toLowerCase() || String(o.value ?? o) === t);
    return hit !== undefined ? { value: hit.value ?? hit } : col.free ? { value: t } : { error: `${col.head}: one of the list` };
  }
  return { value: t };
}

/** What a cell shows: a select's label for its value, money with two decimals. */
export function show(value, col) {
  if (value === null || value === undefined || value === "") return "";
  if (col.type === "select") { const o = (col.options || []).find((x) => String(x.value ?? x) === String(value)); return o ? String(o.label ?? o) : String(value); }
  if (col.type === "money" && typeof value === "number") return value.toFixed(2);
  return String(value);
}
