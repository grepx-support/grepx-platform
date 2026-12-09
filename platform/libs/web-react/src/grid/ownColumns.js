/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The person's own columns as grid columns: a formula column reads its result (worked out once per row version and
// kept), a notes column reads the note kept for the row on this browser. Pure apart from the parser passed in.
import { evaluator } from "./formula.js";
import { valueOf } from "./view.js";

export function ownColumns(own, base, { Parser, notes, keyOf }) {
  return own.map((o) => {
    if (!o.formula) return { ...o, type: "long", get: (r) => (r.draft ? "" : notes[keyOf(r)]?.[o.key] ?? "") };
    let f = null, error = "";
    try { f = Parser ? evaluator(o.formula, base, Parser, valueOf) : null; } catch (err) { error = err.message; }
    const kept = new WeakMap();
    const get = (r) => {
      if (r.draft || !f) return error ? "#NAME?" : "";
      if (!kept.has(r)) kept.set(r, f(r));
      return kept.get(r);
    };
    return { ...o, readOnly: true, numeric: true, get };
  });
}
