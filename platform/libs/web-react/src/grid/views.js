/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Saved views, pure: a grid's way of looking at the rows - search, column filters, sort, quick chips, group, hidden
// columns and their order, compact rows - kept under a name ("Unassigned tomorrow", "By driver"). Mine stay on this
// device; the admin can save one for everyone (the product's /grid-views/<place>).

export const PARTS = ["search", "filters", "sort", "quick", "groupBy", "hidden", "order", "dense"];
export const MAX_VIEWS = 30;

/** The grid's state -> what a view keeps. */
export const snapshot = (s) => Object.fromEntries(PARTS.map((k) => [k, s[k] ?? null]));

/** A view's name: trimmed, 1-40 characters. */
export const nameOf = (raw) => String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 40);

/** Save under a name (replaces one with the same name), newest last, at most MAX_VIEWS. */
export function withView(list, name, state) {
  const n = nameOf(name);
  if (!n) return list;
  return [...list.filter((v) => v.name.toLowerCase() !== n.toLowerCase()), { name: n, state }].slice(-MAX_VIEWS);
}

export const without = (list, name) => list.filter((v) => v.name !== name);
