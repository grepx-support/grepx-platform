/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The formula parser with every Excel function: fast-formula-parser (MIT) reads the formula; the functions it lacks
// (UPPER, MIN, MAX, TEXTJOIN, SWITCH...) come from formula.js (@formulajs/formulajs, MIT). Found once by asking the
// parser, so a function it gains later is its own. Both passed in (engine.jsx), so this file stays pure.

const AT = { sheet: "Grid", row: 1, col: 702 };
const flat = (a) => (Array.isArray(a) ? a.flat(Infinity) : a);
const plain = (a) => (a && typeof a === "object" && !Array.isArray(a) && "value" in a ? a.value : a);   // the parser passes {value, isArray...}

function wrap(fn) {
  return (...args) => {
    const out = fn(...args.map(plain).map(flat));
    return out instanceof Error ? String(out.message || "#VALUE!") : out;
  };
}

export function withAllFunctions(Parser, lib) {
  const probe = new Parser({ onCell: () => 0 });
  const missing = {};
  for (const [name, fn] of Object.entries(lib)) {
    if (typeof fn !== "function" || !/^[A-Z][A-Z0-9]*$/.test(name)) continue;
    try { probe.parse(`${name}(1)`, AT); } catch (err) { if (/not implemented/i.test(String(err?.message || err?.details?.message || ""))) missing[name] = wrap(fn); }
  }
  return class GridParser extends Parser {
    constructor(opts = {}) { super({ ...opts, functions: { ...missing, ...(opts.functions || {}) } }); }
  };
}
