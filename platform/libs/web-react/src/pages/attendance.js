/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Attendance - pure rules shared by the team grid and my month.

export const STATES = { present: ["P", "Present", "good"], late: ["L", "Late", "warn"], leave: ["LV", "On leave", "info"],
  absent: ["A", "Absent", "bad"], open: ["?", "No clock-out", "warn"] };
export const look = (day) => (day?.s ? STATES[day.s] : ["", "", ""]);
export const hours = (m) => (m ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : "");

/** "2026-11" -> "2026-10" (step -1) or "2026-12" (step +1). */
export function shift(month, step) {
  const [y, m] = month.split("-").map(Number), d = new Date(Date.UTC(y, m - 1 + step, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export const weekday = (iso) => "SMTWTFS"[new Date(`${iso}T00:00:00Z`).getUTCDay()];
export const weekend = (iso) => [0, 6].includes(new Date(`${iso}T00:00:00Z`).getUTCDay());

/** The correction body; null while a time or the reason is missing. */
export function fixBody({ date, clock_in, clock_out, reason }) {
  const t = /^([01]\d|2[0-3]):[0-5]\d$/;
  return date && t.test(clock_in) && t.test(clock_out) && reason.trim() ? { date, clock_in, clock_out, reason: reason.trim() } : null;
}
