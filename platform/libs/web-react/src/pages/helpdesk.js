/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Helpdesk - pure rules shared by the desk and the asker's page.

export const STATES = [{ id: "todo", label: "New", tone: "info" }, { id: "in_progress", label: "Working on it", tone: "warn" },
  { id: "blocked", label: "Waiting", tone: "" }, { id: "done", label: "Resolved", tone: "good" }];
export const stateOf = (id) => STATES.find((s) => s.id === id) || STATES[0];
export const when = (at) => String(at || "").slice(0, 16).replace("T", " ");

/** The ask body; null while kind, subject or text is missing. */
export function askBody({ kind, subject, text, urgent }) {
  return kind && subject.trim() && text.trim() ? { kind, subject: subject.trim(), text: text.trim(), urgent: !!urgent } : null;
}

/** The desk's list after a filter: "late", "mine" (owner = me), "unowned", or a kind id; "" = all. */
export function filtered(tickets, filter, me) {
  const by = { late: (t) => t.late, mine: (t) => t.owner === me, unowned: (t) => !t.owner && t.state !== "done" };
  return !filter ? tickets : tickets.filter(by[filter] || ((t) => t.kind === filter));
}
