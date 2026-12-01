/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Which item each sheet row is, kept true while the user sorts, inserts, deletes and drags rows (and undoes them): the
// engine reports each of those changes and the keys move the same way. A sort over only some of the columns moves
// values between items instead - the caller saves those cells.
import { FIRST } from "./book.js";

export const ROW_MOVES = {
  REORDER: "sheet.mutation.reorder-range",
  INSERT: "sheet.mutation.insert-row",
  REMOVE: "sheet.mutation.remove-rows",
  MOVE: "sheet.mutation.move-rows",
};

export class RowKeys {
  constructor(keys = []) { this.keys = [...keys]; }
  at(row) { return row >= FIRST ? this.keys[row - FIRST] : undefined; }
  set(row, key) { this.keys[row - FIRST] = key; }
  rowOf(key) { const i = this.keys.indexOf(key); return i < 0 ? -1 : i + FIRST; }

  /** A whole-row sort: new row r holds what was at order[r]. */
  reorder(order) {
    const old = [...this.keys];
    for (const [to, from] of Object.entries(order)) this.keys[Number(to) - FIRST] = old[Number(from) - FIRST];
  }
  insert({ startRow, endRow }) { if (startRow >= FIRST) this.keys.splice(startRow - FIRST, 0, ...Array(endRow - startRow + 1).fill(undefined)); }
  remove({ startRow, endRow }) {
    const from = Math.max(startRow, FIRST);
    if (endRow >= from) this.keys.splice(from - FIRST, endRow - from + 1);
  }
  /** Rows [from, from+count) moved to before row `to` (as it was before the move). */
  move(sourceRange, targetRange) {
    const from = sourceRange.startRow, count = sourceRange.endRow - from + 1, to = targetRange.startRow;
    if (from < FIRST || to < FIRST) return;
    while (this.keys.length < from - FIRST + count) this.keys.push(undefined);
    const items = this.keys.splice(from - FIRST, count);
    this.keys.splice((to > from ? to - count : to) - FIRST, 0, ...items);
  }
}
