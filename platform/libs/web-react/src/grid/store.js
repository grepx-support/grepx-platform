/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The rows a grid holds: the page's items plus rows being added (drafts, "new-1"...), found by key; a change makes a new
// row object (so cached formula results follow it) and tells the grid to draw again. A draft that the service accepted
// becomes its item, and its old key keeps pointing at it (edits still queued for it go to the item).
export class RowStore {
  constructor(rows, rowKey) {
    this.rowKey = rowKey;
    this.rows = rows.slice();
    this.alias = new Map();
    this.seq = 0;
    this.version = 0;
    this.subs = new Set();
    this.index = null;
  }

  keyOf(r) { return r.draft || String(this.rowKey(r)); }
  at(key) {
    if (!this.index) this.index = new Map(this.rows.map((r, i) => [this.keyOf(r), i]));
    const k = this.alias.get(key) || key;
    return this.index.has(k) ? this.index.get(k) : -1;
  }
  get(key) { const i = this.at(key); return i < 0 ? null : this.rows[i]; }
  realKey(key) { return this.alias.get(key) || key; }

  patch(key, values) { const i = this.at(key); if (i >= 0) { this.rows[i] = { ...this.rows[i], ...values }; this.bump(); } }
  put(key, item) { const i = this.at(key); if (i >= 0 && item) { this.rows[i] = item; this.index = null; this.bump(); } }
  addDraft(values = {}) { const id = `new-${++this.seq}`; this.rows.push({ ...values, draft: id }); this.index = null; this.bump(); return id; }
  settle(id, item) {
    const i = this.at(id);
    if (i < 0 || !item) return;
    this.rows[i] = item; this.index = null; this.alias.set(id, String(this.rowKey(item))); this.bump();
  }
  draftValues(id) { const { draft, ...values } = this.get(id) || {}; void draft; return Object.fromEntries(Object.entries(values).filter(([, v]) => v !== "" && v !== null && v !== undefined)); }

  bump() { this.version++; this.subs.forEach((f) => f(this.version)); }
  subscribe(f) { this.subs.add(f); return () => this.subs.delete(f); }
}
