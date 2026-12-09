/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Quick filters, pure: one-click chips above a grid, each with how many rows it would show - the way a dispatcher with
// 500 jobs a day narrows down ("Today", "Needs a driver", "Morning"). The product says what they are:
//   quick={[{ id: "day", label: "Day", one: true, items: [{ id: "today", label: "Today", test: (row) => bool }] }, ...]}
// Inside a group the chips add up (OR; `one`: only one at a time), groups narrow each other (AND). A chip's count is
// what it would show with the other groups as they are (faceted), so a 0 says "nothing there" before the click.

/** on: {groupId: [itemId]} -> does the row pass every group (except `skip`)? */
export function passes(row, groups, on, skip = "") {
  for (const g of groups) {
    const ids = on[g.id] || [];
    if (g.id === skip || !ids.length) continue;
    if (!g.items.some((it) => ids.includes(it.id) && it.test(row))) return false;
  }
  return true;
}

/** Row indexes (already searched / filtered) -> {groupId: {itemId: count}}. */
export function counts(rows, idx, groups, on) {
  const out = Object.fromEntries(groups.map((g) => [g.id, Object.fromEntries(g.items.map((it) => [it.id, 0]))]));
  for (const i of idx) {
    const r = rows[i];
    if (r.draft || r.readOnly) continue;                    // counted: the items, not information lines (shown all the same)
    for (const g of groups) {
      if (!passes(r, groups, on, g.id)) continue;
      for (const it of g.items) if (it.test(r)) out[g.id][it.id]++;
    }
  }
  return out;
}

/** Click a chip: on / off (a `one` group: only that one, or none). */
export function toggle(on, group, itemId) {
  const now = on[group.id] || [];
  const next = now.includes(itemId) ? now.filter((x) => x !== itemId) : group.one ? [itemId] : [...now, itemId];
  const out = { ...on, [group.id]: next };
  if (!next.length) delete out[group.id];
  return out;
}

/** The chips on, as words: "Today, Needs a driver". */
export const quickText = (groups, on) => groups.flatMap((g) => g.items.filter((it) => (on[g.id] || []).includes(it.id)).map((it) => it.label)).join(", ");
