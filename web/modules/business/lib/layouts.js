/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */

// A screen's company layout (/layouts/<place>: what the admin chose for everyone) as the kit's DashboardGrid wants it:
//   new DashboardGrid({ registry, store, key, ctx, company: await companyLayout("home") }).mount(el)
// Someone who cannot read it (or a product without the route) gets no company layout: the product's default.
import { api } from "/assets/app.js";

export async function companyLayout(place) {
  const r = await api(`/layouts/${place}`).catch(() => ({ layout: null, can_set: false }));
  return {
    layout: r.layout || null,
    canSet: !!r.can_set,
    save: async (layout) => (await api(`/layouts/${place}`, { method: "PUT", body: layout })).layout,
    reset: async () => (await api(`/layouts/${place}`, { method: "DELETE" })).layout,
  };
}
