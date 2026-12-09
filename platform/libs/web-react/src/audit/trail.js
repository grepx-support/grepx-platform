/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The audit trail as people read it, pure: a change "Driver: Tiger → Ali", when in the viewer's own time, the query.

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n) => String(n).padStart(2, "0");

/** "Driver: Tiger → Ali" (a blank side shows as "—"). */
export const changeText = (c) => (c.from ? `${c.label}: ${c.from} → ${c.to || "—"}` : `${c.label}: ${c.to}`);

/** A new record's values on one line: "Date 2026-12-08 · Time 10:00 · Customer Raffles" (the first n). */
export const madeText = (changes, n = 6) => changes.slice(0, n).map((c) => `${c.label} ${c.to}`).join(" · ") + (changes.length > n ? ` · +${changes.length - n} more` : "");

/** An ISO moment -> "Tue 08 Dec 2026, 14:05" in this browser's time zone. */
export function whenText(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso || "");
  return `${DAYS[d.getDay()]} ${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The filters as the BFF's query string (blank ones left out). */
export const queryOf = (f) => new URLSearchParams(Object.entries(f).filter(([, v]) => v !== "" && v !== undefined && v !== null)).toString();

export const KIND_LABEL = { job: "Job", invoice: "Invoice", bill: "Bill", payment: "Payment" };
export const kindLabel = (k) => KIND_LABEL[k] || String(k || "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
