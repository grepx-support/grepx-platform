/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// What a grid selection covers, pure and tested, for "Edit selection": the user selects cells, whole rows (the row
// numbers) or whole columns (with Ctrl for several blocks), the cells open in a panel, are changed there - one by one or
// a whole column at once - and are put back in one go (one undo). Only what can be edited is offered: read-only rows
// (an information line) and columns (read-only, formulas, the user's own) are left out and counted.
import { parseEdit } from "./cells.js";

export const ONE_BY_ONE = 300;                       // more rows than this: the panel offers "set the whole column" only

const range = (from, n) => Array.from({ length: Math.max(0, n) }, (_, i) => from + i);
const uniq = (list) => [...new Set(list)].sort((a, b) => a - b);

/** {ranges: [{x, y, width, height}], rows: [view rows], columns: [shown cols]} -> {rows, cols} as sorted positions. */
export function positions({ ranges = [], rows = [], columns = [] } = {}, { count, width }) {
  const r = [...rows], c = [...columns];
  for (const g of ranges) { r.push(...range(g.y, g.height)); c.push(...range(g.x, g.width)); }
  if (rows.length) c.push(...range(0, width));                                  // whole rows: every column
  if (columns.length) r.push(...range(0, count));                               // whole columns: every row shown
  return { rows: uniq(r).filter((i) => i >= 0 && i < count), cols: uniq(c).filter((i) => i >= 0 && i < width) };
}

export const editableCol = (col) => !!col && !col.readOnly && !col.formula && !col.own;
export const editableRow = (row) => !!row && !row.readOnly;                    // drafts too: edited in place until Save

/** Positions -> {items: [row], cols: [col], skippedRows, skippedCols}. rowAt(i): the row at view position i. */
export function editable(pos, { rowAt, shown }) {
  const all = pos.rows.map(rowAt), cols = pos.cols.map((c) => shown[c]);
  const items = all.filter(editableRow), keep = cols.filter(editableCol);
  return { items, cols: keep, skippedRows: all.length - items.length, skippedCols: cols.length - keep.length };
}

const id = (i, col) => `${i}|${col.key}`;
/** The panel's starting values: {"rowIndex|key": value as stored}. */
export function draftOf(items, cols, get) {
  const out = {};
  items.forEach((row, i) => cols.forEach((col) => { const v = get(row, col); out[id(i, col)] = v ?? ""; }));
  return out;
}

/** The same value in a column for every row. */
export function setColumn(draft, items, col, value) {
  const out = { ...draft };
  items.forEach((_, i) => { out[id(i, col)] = value; });
  return out;
}

const same = (a, b) => String(a ?? "") === String(b ?? "");

/** What changed, checked like a typed cell: {changes: [{row, key, value}], errors: [{i, key, why}]}. */
export function changesOf(items, cols, draft, get) {
  const changes = [], errors = [];
  items.forEach((row, i) => cols.forEach((col) => {
    const raw = draft[id(i, col)];
    if (same(raw, get(row, col))) return;
    const p = parseEdit(col, raw);
    if (!p.ok) errors.push({ i, key: col.key, why: p.why });
    else if (!same(p.value, get(row, col))) changes.push({ row, key: col.key, value: p.value });
  }));
  return { changes, errors };
}

export const cellId = id;

/** Text copied from Excel (tabs between cells, a line per row) -> [[cell]] without the trailing empty line. */
export const tsv = (text) => String(text ?? "").replace(/\r/g, "").replace(/\n$/, "").split("\n").map((line) => line.split("\t"));

/** A block pasted at (row i, column j) of the panel: filled right and down as far as the panel goes; a list's label
 * becomes its value, anything else is kept as typed (checked on Put back). */
export function pasteInto(draft, items, cols, i, j, text) {
  const out = { ...draft };
  tsv(text).forEach((line, di) => line.forEach((raw, dj) => {
    const row = i + di, col = cols[j + dj];
    if (row >= items.length || !col) return;
    const p = parseEdit(col, raw);
    out[id(row, col)] = p.ok ? p.value : raw;
  }));
  return out;
}

/** Copy one row's values to every row (the panel's "same as first row" for a column). */
export const isBlock = (text) => /[\t\n]/.test(String(text ?? "").replace(/\n$/, ""));
