/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Every edit in a grid saved to its item through the page's own calls - onSave(row, key, value) for an item's cell,
// onAdd(values) for a row being added, only when the person presses Save (saveDrafts) - one at a time per row, in order. While saving a cell is marked "saving"; a
// refusal keeps what was typed, marks the cell with the service's reason; a row being added that the service does not
// take yet is marked "needs" with why (it is tried again with each cell filled). Undo / redo go back through the same saves.
const why = (err) => String(err?.message || err || "not saved").slice(0, 200);
const same = (a, b) => String(a ?? "") === String(b ?? "");

export class EditQueue {
  constructor({ store, onSave, onAdd, onMarks = () => {} }) {
    Object.assign(this, { store, onSave, onAdd, onMarks });
    this.marks = new Map();
    this.chains = new Map();
    this.past = [];
    this.future = [];
    this.latest = new Map();                                  // row|field -> the number of its newest edit
    this.count = 0;
  }

  list() { return [...this.marks.values()]; }
  markOf(rowKey, key) { const k = this.store.realKey(rowKey); return this.marks.get(`${k}|${key}`) || this.marks.get(`${k}|`); }
  mark(rowKey, key, m) { const k = this.store.realKey(rowKey); this.marks.set(`${k}|${key ?? ""}`, { rowKey: k, key, ...m }); this.onMarks(this.list()); }
  clear(rowKey, key) {
    const k = this.store.realKey(rowKey);
    for (const id of [...this.marks.keys()]) if (id === `${k}|${key ?? ""}` || (key === undefined && id.startsWith(`${k}|`))) this.marks.delete(id);
    this.onMarks(this.list());
  }

  chain(rowKey, task) {
    const k = this.store.realKey(rowKey);
    const next = (this.chains.get(k) || Promise.resolve()).then(task, task);
    this.chains.set(k, next);
    return next;
  }

  /** Change one cell. `record`: false for undo / redo themselves. */
  edit(rowKey, key, value, { record = true } = {}) {
    const row = this.store.get(rowKey);
    if (!row || same(row[key], value)) return Promise.resolve();
    const before = row[key];
    this.store.patch(rowKey, { [key]: value });
    if (record) { this.past.push({ rowKey, key, before, after: value }); this.future = []; }
    if (row.draft && !this.store.alias.has(rowKey)) return Promise.resolve();   // a draft waits for Save
    this.mark(rowKey, key, { kind: "saving" });
    const n = ++this.count;
    this.latest.set(`${this.store.realKey(rowKey)}|${key}`, n);
    return this.chain(rowKey, async () => {
      const current = this.store.get(rowKey);
      try {
        const item = await this.onSave(current, key, value);
        if (this.latest.get(`${this.store.realKey(rowKey)}|${key}`) === n) this.clear(rowKey, key);
        if (item && typeof item === "object") this.store.put(this.store.realKey(rowKey), { ...item, ...this.newer(rowKey, n) });
      } catch (err) { this.mark(rowKey, key, { kind: "bad", text: why(err) }); }
    });
  }

  /** Fields of a row edited after edit n: the service's answer to an older save must not overwrite what was typed since. */
  newer(rowKey, n) {
    const k = this.store.realKey(rowKey), row = this.store.get(rowKey) || {}, out = {};
    for (const [id, m] of this.latest) if (m > n && id.startsWith(`${k}|`)) { const f = id.slice(k.length + 1); out[f] = row[f]; }
    return out;
  }

  /** Save: every row being added goes to the service; refused ones stay drafts, marked with why. */
  saveDrafts() { return Promise.all(this.store.drafts().map((id) => this.adding(id))); }
  discard() { for (const id of this.store.drafts()) this.clear(id); this.past = this.past.filter((e) => !(e.many || [e]).some((x) => this.store.get(x.rowKey)?.draft)); this.store.discard(); }

  adding(id) {
    return this.chain(id, async () => {
      if (this.store.alias.has(id)) return;                                   // taken already: later edits went to the item
      const values = this.store.draftValues(id);
      if (!Object.keys(values).length) return;
      this.mark(id, undefined, { kind: "saving" });
      try {
        const item = await this.onAdd(values);
        this.clear(id);
        this.store.settle(id, item);
      } catch (err) { this.clear(id); this.mark(id, undefined, { kind: "needs", text: why(err) }); }
    });
  }

  /** Many cells at once (a selection put back): saved like typed cells, undone / redone as one step. Returns how many changed. */
  editMany(list) {
    const done = [];
    for (const { rowKey, key, value } of list) {
      const row = this.store.get(rowKey);
      if (!row || same(row[key], value)) continue;
      done.push({ rowKey, key, before: row[key], after: value });
      this.edit(rowKey, key, value, { record: false });
    }
    if (done.length) { this.past.push({ many: done }); this.future = []; }
    return done.length;
  }

  step(e, back) { for (const x of e.many || [e]) this.edit(x.rowKey, x.key, back ? x.before : x.after, { record: false }); }
  undo() { const e = this.past.pop(); if (!e) return null; this.future.push(e); this.step(e, true); return e; }
  redo() { const e = this.future.pop(); if (!e) return null; this.past.push(e); this.step(e, false); return e; }
}
