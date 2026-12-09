/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The user's own formula columns: Excel formulas over the row's columns by their heading - =[Sales Amt]+[Midnight
// Surcharge]-[Costing], =IF([No. Pax]>10,"Coach","Van"), =ROUND([Costing]/[Sales Amt]*100,1) - 280 Excel functions
// (fast-formula-parser, MIT, passed in as Parser so this file stays light). Pure apart from the parser.
import { valueOf as plainValue } from "./view.js";

const REF = /\[([^\]]+)\]/g;
const letters = (i) => { let s = ""; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

/** "=[A b]*2" -> { text: "A1*2", used: [column] }; an unknown heading throws (said to the user). */
export function compile(expr, columns) {
  const used = [];
  const text = String(expr || "").trim().replace(/^=/, "").replace(REF, (_, head) => {
    const c = columns.find((x) => String(x.head).toLowerCase() === head.trim().toLowerCase());
    if (!c) throw new Error(`No column called "${head.trim()}"`);
    if (!used.includes(c)) used.push(c);
    return `${letters(used.indexOf(c))}1`;
  });
  if (!text) throw new Error("Type a formula, e.g. =[Sales Amt]-[Costing]");
  return { text, used };
}

const NUMERIC = new Set(["number", "money"]);
const cellValue = (col, v) => (v === "" || v === null || v === undefined ? null : NUMERIC.has(col.type) || col.numeric ? Number(v) : v);

/** -> row => result (a number, text, true / false, or an Excel error such as "#DIV/0!"). */
export function evaluator(expr, columns, Parser, get = plainValue) {
  const { text, used } = compile(expr, columns);
  let row = null;
  const parser = new Parser({
    onCell: ({ col }) => cellValue(used[col - 1], get(row, used[col - 1])),
    onRange: (ref) => [used.slice(ref.from.col - 1, ref.to.col).map((c) => cellValue(c, get(row, c)))],
  });
  return (r) => {
    row = r;
    try {
      const out = parser.parse(text, { sheet: "Grid", row: 1, col: 702 });
      if (out && typeof out === "object" && "error" in out) return String(out.error);
      return Array.isArray(out) ? out.flat()[0] : out;
    } catch (err) { return err?.error ? String(err.error) : "#ERROR!"; }
  };
}
