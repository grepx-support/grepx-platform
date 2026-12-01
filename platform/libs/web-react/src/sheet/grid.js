/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The Sheet's rules, pure and tested: moving the cursor, Excel's clipboard (tab-separated rows), what a typed value
// becomes for a column type, and how a pasted block lands on rows that exist and rows to add.

export const TYPES = ["text", "number", "money", "date", "time", "select", "long"];

/** The cursor after a key: arrows, Tab / Shift+Tab (wrap to the next / previous row), Enter (down), Home / End. */
export function move({ row, col }, key, { rows, cols }, shift = false) {
  const clamp = (r, c) => ({ row: Math.max(0, Math.min(rows - 1, r)), col: Math.max(0, Math.min(cols - 1, c)) });
  switch (key) {
    case "ArrowUp": return clamp(row - 1, col);
    case "ArrowDown": case "Enter": return clamp(row + (shift ? -1 : 1), col);
    case "ArrowLeft": return clamp(row, col - 1);
    case "ArrowRight": return clamp(row, col + 1);
    case "Tab": return shift ? (col > 0 ? clamp(row, col - 1) : clamp(row - 1, cols - 1)) : (col < cols - 1 ? clamp(row, col + 1) : clamp(row + 1, 0));
    case "Home": return clamp(row, 0);
    case "End": return clamp(row, cols - 1);
    default: return { row, col };
  }
}

/** Excel / Google Sheets clipboard text -> rows of cells (quoted cells may hold tabs and new lines). */
export function parseTSV(text) {
  const rows = [[]];
  let cell = "", quoted = false;
  const s = String(text ?? "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === "\t") { rows[rows.length - 1].push(cell); cell = ""; }
    else if (ch === "\n") { rows[rows.length - 1].push(cell); cell = ""; rows.push([]); }
    else cell += ch;
  }
  rows[rows.length - 1].push(cell);
  if (rows.length > 1 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === "") rows.pop();   // the trailing new line
  return rows;
}

/** Rows of cells -> clipboard text Excel reads (cells with tabs, new lines or quotes are quoted). */
export const toTSV = (rows) => rows.map((r) => r.map((v) => { const t = String(v ?? ""); return /[\t\n"]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join("\t")).join("\n");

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

/** A pasted block at (row, col) -> {edits: [{row, key, raw}], adds: [{key: raw}]} - cells past the last column dropped,
 * rows past the last row become new rows; read-only columns are skipped. */
export function pastePlan(block, at, columns, rowCount) {
  const edits = [], adds = [];
  block.forEach((cells, i) => {
    const r = at.row + i, add = {};
    cells.forEach((raw, j) => {
      const col = columns[at.col + j];
      if (!col || col.readOnly) return;
      if (r < rowCount) edits.push({ row: r, key: col.key, raw }); else add[col.key] = raw;
    });
    if (r >= rowCount && Object.values(add).some((v) => String(v).trim() !== "")) adds.push(add);
  });
  return { edits, adds };
}
