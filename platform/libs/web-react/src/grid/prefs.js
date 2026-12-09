/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// How a person has set a grid up, kept on this browser per grid: column widths and order, hidden columns, how many are
// frozen, their own columns (formulas, notes) and their notes by item. Never sent to the service.
const PREFIX = "grepx.grid.";
export const EMPTY = Object.freeze({ widths: {}, order: [], hidden: [], freeze: 1, own: [], notes: {} });

export function loadPrefs(name, store = globalThis.localStorage) {
  try { return { ...EMPTY, ...(JSON.parse(store?.getItem(PREFIX + name) || "{}") || {}) }; } catch { return { ...EMPTY }; }
}

export function savePrefs(name, prefs, store = globalThis.localStorage) {
  try { store?.setItem(PREFIX + name, JSON.stringify(prefs)); } catch { /* storage full or blocked: kept for this visit */ }
}

/** Rows being added and not saved yet (their values), kept on this browser per grid so a reload does not lose them. */
export function loadDrafts(name, store = globalThis.localStorage) {
  try { const d = JSON.parse(store?.getItem(`${PREFIX}${name}.drafts`) || "[]"); return Array.isArray(d) ? d : []; } catch { return []; }
}

export function saveDrafts(name, drafts, store = globalThis.localStorage) {
  try { if (drafts.length) store?.setItem(`${PREFIX}${name}.drafts`, JSON.stringify(drafts)); else store?.removeItem(`${PREFIX}${name}.drafts`); } catch { /* kept for this visit */ }
}

/** The columns shown, in the person's order (new columns at their place in the page's order), hidden ones left out. */
export function arrange(columns, prefs) {
  const at = new Map(prefs.order.map((k, i) => [k, i]));
  const base = new Map(columns.map((c, i) => [c.key, i]));
  const rank = (c) => (at.has(c.key) ? at.get(c.key) : prefs.order.length + base.get(c.key));   // arranged first, the rest after in their own order
  return columns.filter((c) => !prefs.hidden.includes(c.key))
    .sort((a, b) => rank(a) - rank(b))
    .map((c) => ({ ...c, width: prefs.widths[c.key] || c.width || 120 }));
}

/** Move a shown column from one place to another -> the new order of every key. */
export function moved(shown, all, from, to) {
  const keys = shown.map((c) => c.key);
  const [k] = keys.splice(from, 1);
  keys.splice(to, 0, k);
  return [...keys, ...all.map((c) => c.key).filter((x) => !keys.includes(x))];
}
