/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Figures at the foot of a grid: the totals of its number and money columns over the rows shown, and Excel's status bar
// for the cells selected (count, sum, average, min, max). Pure.
import { valueOf } from "./view.js";

const isNum = (v) => v !== "" && v !== null && v !== undefined && v !== true && v !== false && Number.isFinite(Number(v));

export function totals(rows, view, columns, get = valueOf) {
  const out = {};
  for (const c of columns.filter((x) => x.type === "money" || x.type === "number" || x.numeric)) {
    if (c.noTotal) continue;
    let s = 0, n = 0;
    for (const i of view) { const v = get(rows[i], c); if (isNum(v)) { s += Number(v); n++; } }
    if (n) out[c.key] = s;
  }
  return out;
}

export function rangeStats(values) {
  const nums = values.filter(isNum).map(Number);
  const count = values.filter((v) => v !== "" && v !== null && v !== undefined).length;
  if (!nums.length) return { count, numbers: 0 };
  const sum = nums.reduce((a, b) => a + b, 0);
  return { count, numbers: nums.length, sum, avg: sum / nums.length, min: Math.min(...nums), max: Math.max(...nums) };
}
