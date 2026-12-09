/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A market map's layout, pure and tested: the largest rows (by size) grouped (sector, category - or one group), groups
// biggest first, each laid out as a squarified treemap with its rows inside it, below its name when there is room.
import { squarify } from "./treemap.js";

const LABEL = 18;

export function groups(rows, { top = 300, group = (r) => r.group || "" } = {}) {
  const by = new Map();
  for (const r of rows.filter((x) => x.size > 0).sort((a, b) => b.size - a.size).slice(0, top)) {
    const name = group(r) || "All";
    if (!by.has(name)) by.set(name, { name, value: 0, rows: [] });
    const g = by.get(name);
    g.value += r.size;
    g.rows.push(r);
  }
  return [...by.values()].sort((a, b) => b.value - a.value);
}

/** -> {tiles: [{r, x, y, w, h}], labels: [{name, x, y, w}]} for a w x h map. */
export function layout(list, w, h) {
  const tiles = [], labels = [];
  const boxes = squarify(list.map((g) => g.value), 0, 0, w, h);
  list.forEach((g, i) => {
    const b = boxes[i], named = list.length > 1 && b.w > 70 && b.h > 44, top = named ? LABEL : 0;
    if (named) labels.push({ name: g.name, x: b.x, y: b.y, w: b.w });
    squarify(g.rows.map((r) => r.size), b.x, b.y + top, b.w, b.h - top).forEach((t, k) => tiles.push({ r: g.rows[k], ...t }));
  });
  return { tiles, labels };
}
