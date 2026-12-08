/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Expense claims, pure: a claim's own reference, the receipt's ref, what the form sends, how a claim's state reads.

const ALNUM = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/** A claim's reference (8 letters / digits) - made in the browser so the receipt can be filed under it first. */
export const newRef = (rand = Math.random) => Array.from({ length: 8 }, () => ALNUM[Math.floor(rand() * ALNUM.length)]).join("");

/** The receipt's ref: only its owner (and HR) sees it. */
export const receiptRef = (ref, employeeId) => `expense:${ref}.${employeeId}`;

/** The form as the BFF wants it, or null while something needed is missing. */
export function claimBody(f, ref, fileId = "") {
  const amount = Number(f.amount);
  if (!f.category || !f.date || String(f.what || "").trim().length < 2 || !(amount > 0)) return null;
  return { ref, date: f.date, category: f.category, what: String(f.what).trim(), amount, file_id: fileId };
}

const STATES = { pending: ["Waiting for approval", "warn"], approved: ["Approved - in the next payroll", "good"], rejected: ["Not approved", "bad"],
  withdrawn: ["Withdrawn", ""] };
export const stateOf = (s) => { const [label, tone] = STATES[s] || [s, ""]; return { label, tone }; };
