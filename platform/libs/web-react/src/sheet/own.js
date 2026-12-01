/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The user's own columns (right of the item's columns: their formulas and notes) kept with the sheet on this browser,
// by item - so they come back next time and follow the item when rows are sorted. Never sent to the service.
const PREFIX = "grepx.sheet.own.";

export function loadOwn(name, store = globalThis.localStorage) {
  try { return JSON.parse(store?.getItem(PREFIX + name) || "{}") || {}; } catch { return {}; }
}

export function saveOwn(name, own, store = globalThis.localStorage) {
  try { store?.setItem(PREFIX + name, JSON.stringify(own)); } catch { /* storage full or blocked: kept for this visit only */ }
}

/** Put one own cell ({v, f} or null to clear) for an item at offset `j` (0 = the first own column). */
export function putOwn(own, key, j, cell) {
  const line = { ...(own[key] || {}) };
  if (cell && (cell.v !== undefined && cell.v !== null && cell.v !== "" || cell.f)) line[j] = cell.f ? { f: cell.f } : { v: cell.v };
  else delete line[j];
  const next = { ...own };
  if (Object.keys(line).length) next[key] = line; else delete next[key];
  return next;
}
