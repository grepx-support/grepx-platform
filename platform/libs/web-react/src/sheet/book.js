/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The workbook a Sheet opens, pure and tested: row 0 is the column heads (frozen), one row per item from row 1, blank
// rows below to add new ones, and spare columns on the right for the user's own formulas and notes. Also the way back:
// which cells a change touched, and a cell's value (Excel date / time serials included) -> the column's value.
import { coerce, show } from "./grid.js";

export const FIRST = 1;                       // the first item's row (row 0 holds the heads)
export const BLANK_ROWS = 200;
export const OWN_COLS = 10;
export const MONEY = "#,##0.00";
const WIDTH = { long: 280, money: 100, number: 80, date: 96, time: 70, select: 140, text: 120 };
const HEAD = { bl: 1, bg: { rgb: "#EEF1F5" } };
export const BAD = "#FDE2E1";

/** The style a column's cells carry; `bad` adds the could-not-save colour. */
export function styleOf(col, bad = false) {
  const s = {};
  if (col.type === "money") s.n = { pattern: MONEY };
  if (col.type === "long") s.tb = 3;                                          // wrap
  if (col.readOnly) s.cl = { rgb: "#6B7280" };
  if (bad) s.bg = { rgb: BAD };
  return s;
}

/** A stored value -> what the engine holds: numbers stay numbers, a list shows its label, the rest as text. */
export function toCell(value, col) {
  if (value === null || value === undefined || value === "") return null;
  if ((col.type === "money" || col.type === "number") && typeof value === "number") return value;
  return show(value, col);
}

/** columns + rows (+ the user's own cells by row key) -> the workbook data the engine opens. */
export function workbook({ id, name, columns, rows, rowKey, own = {} }) {
  const cellData = { 0: {} };
  columns.forEach((c, j) => { cellData[0][j] = { v: c.head, s: HEAD }; });
  rows.forEach((row, i) => {
    const line = {};
    columns.forEach((c, j) => { const v = toCell(row[c.key], c); line[j] = { ...(v === null ? {} : { v }), s: styleOf(c) }; });
    Object.entries(own[rowKey(row)] || {}).forEach(([j, cell]) => { line[columns.length + Number(j)] = cell; });
    cellData[i + FIRST] = line;
  });
  const columnData = {};
  columns.forEach((c, j) => { columnData[j] = { w: c.width || WIDTH[c.type || "text"] || 120 }; });
  const sid = `${id}-s`;
  return {
    id, name, sheetOrder: [sid],
    sheets: { [sid]: { id: sid, name, rowCount: rows.length + FIRST + BLANK_ROWS, columnCount: columns.length + OWN_COLS,
      freeze: { xSplit: 0, ySplit: FIRST, startRow: FIRST, startColumn: 0 }, cellData, columnData, defaultColumnWidth: 100 } },
  };
}

const DAY = 86400000, EPOCH = Date.UTC(1899, 11, 30);                         // Excel's day 0
const pad = (n) => String(n).padStart(2, "0");
export const serialDate = (n) => new Date(EPOCH + Math.floor(n) * DAY).toISOString().slice(0, 10);
export function serialTime(n) { const m = Math.round((n - Math.floor(n)) * 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; }

/** A cell's value from the engine -> {value} or {error} for the column (a typed date may arrive as a serial). */
export function fromCell(v, col) {
  if (typeof v === "number" && col.type === "date") return { value: serialDate(v) };
  if (typeof v === "number" && col.type === "time") return { value: serialTime(v) };
  if (typeof v === "boolean") return coerce(v ? "TRUE" : "FALSE", col);
  return coerce(v === null || v === undefined ? "" : v, col);
}

/** The cells a set-range-values change wrote content to (a style-only change is not an edit): [[row, col]]. */
export function touched(cellValue = {}) {
  const out = [];
  for (const [r, line] of Object.entries(cellValue || {})) {
    for (const [c, cell] of Object.entries(line || {})) {
      if (cell === null || cell === undefined || "v" in cell || "f" in cell || "si" in cell || "p" in cell) out.push([Number(r), Number(c)]);
    }
  }
  return out;
}

/** Every cell of a range: [[row, col]]. */
export function cellsOf({ startRow, endRow, startColumn, endColumn }) {
  const out = [];
  for (let r = startRow; r <= endRow; r++) for (let c = startColumn; c <= endColumn; c++) out.push([r, c]);
  return out;
}
