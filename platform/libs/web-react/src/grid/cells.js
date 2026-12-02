/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A grid column's values in and out: what a cell shows (money as 1,234.50, a list column's label) and what a typed,
// pasted or filled text becomes (a number, a date as YYYY-MM-DD, a time as HH:MM, a list column's value) - or why not.
// Pure; the grid engine turns these into its own cells.
import { labelOf, optLabel } from "./view.js";

const money = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const plain = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 });

/** A value as the text a cell shows. */
export function display(col, v) {
  if (v === null || v === undefined || v === "") return "";
  if (col.type === "money") return Number.isFinite(Number(v)) ? money.format(Number(v)) : String(v);
  if (col.type === "number" || (col.numeric && typeof v === "number")) return Number.isFinite(Number(v)) ? plain.format(Number(v)) : String(v);
  if (col.type === "date") { const d = parseDate(v); return d ? showDate(d) : String(v); }
  return labelOf(col, v);
}

const SHOW = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** "2026-12-02" -> "Wed 02 Dec 2026". */
export function showDate(d) {
  const [y, m, dd] = d.split("-").map(Number);
  return `${DAY[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]} ${pad(dd)} ${SHOW[m - 1]} ${y}`;
}

const pad = (n) => String(n).padStart(2, "0");
const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export function parseDate(s) {
  const t = String(s).trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return ok3(m[1], m[2], m[3]);
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);                       // day first, as the operators write it
  if (m) return ok3(m[3].length === 2 ? `20${m[3]}` : m[3], m[2], m[1]);
  m = t.match(/^(?:[a-z]{3},?\s+)?(\d{1,2})[\s-]+([a-z]{3})[a-z]*[\s-,]+(\d{4})$/i);
  if (m && MON.includes(m[2].toLowerCase())) return ok3(m[3], MON.indexOf(m[2].toLowerCase()) + 1, m[1]);
  return null;
}
function ok3(y, mo, d) {
  const dt = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  return dt.getUTCMonth() === Number(mo) - 1 && dt.getUTCDate() === Number(d) ? `${y}-${pad(mo)}-${pad(d)}` : null;
}

export function parseTime(s) {
  const m = String(s).trim().toLowerCase().match(/^(\d{1,2})(?::?(\d{2}))?(?::\d{2})?\s*(am|pm)?$/);
  if (!m) return null;
  let h = Number(m[1]); const mi = Number(m[2] || 0);
  if (m[3] === "pm" && h < 12) h += 12;
  if (m[3] === "am" && h === 12) h = 0;
  return h < 24 && mi < 60 ? `${pad(h)}:${pad(mi)}` : null;
}

/** Text typed / pasted into a column -> { ok, value } or { ok: false, why }. Blank clears. */
export function parseEdit(col, raw) {
  const s = raw === null || raw === undefined ? "" : typeof raw === "number" ? raw : String(raw).trim();
  if (s === "") return { ok: true, value: "" };
  switch (col.type) {
    case "number": case "money": {
      const n = typeof s === "number" ? s : Number(String(s).replace(/[,\s$]/g, "").replace(/^\((.*)\)$/, "-$1"));
      return Number.isFinite(n) ? { ok: true, value: n } : { ok: false, why: `"${s}" is not a number` };
    }
    case "date": { const d = parseDate(s); return d ? { ok: true, value: d } : { ok: false, why: `"${s}" is not a date (e.g. 2026-12-31 or 31/12/2026)` }; }
    case "time": { const t = parseTime(s); return t ? { ok: true, value: t } : { ok: false, why: `"${s}" is not a time (e.g. 09:30 or 9:30 pm)` }; }
    case "select": {
      const opts = col.options || [], low = String(s).toLowerCase();
      const o = opts.find((x) => optLabel(x).toLowerCase() === low) || opts.find((x) => String(x?.value ?? x) === String(s));
      return o ? { ok: true, value: o?.value ?? o } : { ok: false, why: `"${s}" is not in the ${col.head} list` };
    }
    default: return { ok: true, value: String(s) };
  }
}
