/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Picking a time fast, pure: what a time cell suggests as you type - like a calendar app. "9" -> 09:00, 09:15, 09:30 ...;
// "930" or "9.30" or "9:30pm" -> that time first; nothing typed -> the quarter hours from the cell's time (or now).
// Times are kept and shown in 24 hours (09:30, 17:45) - one way, as the operators' workbooks write them.
import { parseTime } from "./cells.js";

export const STEP = 15;
const pad = (n) => String(n).padStart(2, "0");

/** Every slot of the day, STEP minutes apart. */
export const slots = (step = STEP) => Array.from({ length: (24 * 60) / step }, (_, i) => `${pad(Math.floor((i * step) / 60))}:${pad((i * step) % 60)}`);

/** "13:30" -> "1:30 pm" beside the 24-hour time, so nobody misreads it. */
export function spoken(t) {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "am" : "pm"}`;
}

/** What to offer for the text typed (q) and the time the cell has (around): at most `n` times. */
export function suggest(q, around = "", n = 12) {
  const all = slots(), text = String(q || "").trim().toLowerCase();
  if (!text) {
    const from = Math.max(0, all.findIndex((s) => s >= (around || "00:00")) - 2);
    return all.slice(from, from + n);
  }
  const exact = parseTime(text), out = exact ? [exact] : [];
  const digits = text.replace(/[^0-9]/g, "");
  const pm = /p/.test(text), am = /a/.test(text);
  if (digits.length && digits.length <= 2) {                                     // an hour typed: its quarter hours
    let h = Number(digits);
    if (pm && h < 12) h += 12;
    if (am && h === 12) h = 0;
    if (h < 24) out.push(...all.filter((s) => Number(s.slice(0, 2)) === h));
    if (!pm && !am && h >= 1 && h <= 11) out.push(...all.filter((s) => Number(s.slice(0, 2)) === h + 12));   // 7 -> 07:xx and 19:xx
  }
  return [...new Set(out)].slice(0, n);
}
