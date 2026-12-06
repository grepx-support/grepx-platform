/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Team notices - pure rules: who a choice reaches (same as the server's pick) and the body sent.

export const CHANNELS = [["email", "Email"], ["app", "In the app"], ["whatsapp", "WhatsApp"], ["sms", "SMS"]];
export const SCOPES = [["all", "Everyone"], ["departments", "Departments"], ["sites", "Sites"], ["employee_ids", "People"]];

/** The people a choice reaches: everyone, or anyone in a chosen department / site, or the picked ones. */
export function reach(people, scope, chosen) {
  if (scope === "all") return people;
  const set = new Set(chosen);
  const of = { departments: (p) => p.department, sites: (p) => p.site, employee_ids: (p) => p.id }[scope];
  return of ? people.filter((p) => set.has(of(p))) : people;
}

/** The POST body; null while something needed is missing. */
export function body({ scope, chosen, subject, text, channels }) {
  if (!text.trim() || !channels.length || (scope !== "all" && !chosen.length)) return null;
  return { subject: subject.trim(), text: text.trim(), channels, audience: scope === "all" ? {} : { [scope]: chosen } };
}

export const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
