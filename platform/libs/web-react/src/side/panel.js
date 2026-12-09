/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A side panel's widgets, pure: which show, in what order - the product's list as the company's admin arranged it
// (/layouts/<place>: order + off = removed for everyone) - and the admin's picks back into a company layout.

/** widgets [{id}] + company {order, off} | null -> the widgets shown, in order. */
export function shownWidgets(widgets, company) {
  const off = new Set(company?.off || []), byId = new Map(widgets.map((w) => [w.id, w]));
  const order = [...(company?.order || []).filter((id) => byId.has(id)), ...widgets.map((w) => w.id).filter((id) => !(company?.order || []).includes(id))];
  return order.filter((id) => !off.has(id)).map((id) => byId.get(id));
}

/** The admin's picks [{id, on}] in their order -> the company layout to save. */
export const layoutOf = (picks) => ({ order: picks.map((p) => p.id), off: picks.filter((p) => !p.on).map((p) => p.id), hidden: [], sizes: {} });

/** What the admin starts choosing from: every widget, in the company's order, on unless removed. */
export function picksOf(widgets, company) {
  const off = new Set(company?.off || []);
  const shown = shownWidgets(widgets, null);
  const order = [...(company?.order || []).filter((id) => shown.some((w) => w.id === id)), ...shown.map((w) => w.id).filter((id) => !(company?.order || []).includes(id))];
  return order.map((id) => ({ id, title: widgets.find((w) => w.id === id).title, on: !off.has(id) }));
}

/** Move a pick one place up (-1) or down (+1). */
export function movePick(picks, i, by) {
  const j = i + by;
  if (j < 0 || j >= picks.length) return picks;
  const out = [...picks];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
