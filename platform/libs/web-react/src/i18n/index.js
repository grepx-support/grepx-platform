/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The shared pieces' text: t(key, {vars}) in English (more languages: add a dictionary beside en.js). A {one, other}
// value is a plural picked by vars.n. Pure (no storage, no DOM) - usable by a server-side service too.
import en from "./en.js";

export const locale = "en-US";
const plurals = new Intl.PluralRules(locale);

export function t(key, vars) {
  let s = en[key];
  if (s == null) return key;
  if (typeof s === "object") { const n = Number(vars?.n); s = s[plurals.select(Number.isFinite(n) ? n : 0)] ?? s.other; }
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] == null ? m : String(vars[k]))) : s;
}
