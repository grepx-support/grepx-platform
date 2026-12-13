/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */

// How a business's app looks, all from configuration: an EDITION (the same app presented as another product - its own
// name, logo, colours, words, menu and modules) and a LAYOUT (where the menu sits and how dense the pages are).
//
// product.json:
//   "layout":  "classic"                          the default layout
//   "layouts": ["classic", "topbar", ...]          which layouts a business may use (default: all of LAYOUTS)
//   "editions": { "<id>": {
//       "label": "FleetWise Courier",              shown to the platform operator when choosing
//       "name", "logo", "mark", "tagline", "palette", "palettes", "nav_groups", "mobile_tabs", "home_after_login",
//       "landing", "styles", "page_defaults", "layout"           replace the product's own
//       "theme": {...}, "areas": {...}, "words": {"Jobs": "Deliveries"}                merged over the product's own
//       "modules_add": ["fleetwise/editions/courier"]   loaded first: a route here replaces the product's at the same path
//       "modules_off": ["fleetwise/pricing"], "routes_off": ["/platform/leads"]         left out of this edition
//       "hosts": ["courier.grepx.sg"] } }          before sign-in, the web address picks the edition
//
// Which one applies: the business's own choice (its settings, given by /me "appearance": {edition, layout, locked}), else
// the web address, else the product itself. Nothing here touches the page: app.js applies what these functions decide.

export const LAYOUTS = [
  { id: "classic", label: "Classic", about: "The menu on the left with names. The most on screen for everyday office work." },
  { id: "topbar", label: "Top bar", about: "The menu across the top in groups, so pages get the full width. Familiar from websites." },
  { id: "compact", label: "Compact", about: "An icons-only menu and denser tables. For power users on big screens." },
  { id: "simple", label: "Simple", about: "Bigger text and buttons, the main tasks in a bar at the bottom, the rest under More. For phones, tablets and occasional users." },
];
const KNOWN = LAYOUTS.map((l) => l.id);
const REPLACED = ["name", "logo", "mark", "tagline", "palette", "palettes", "nav_groups", "mobile_tabs", "home_after_login", "landing", "styles",
  "page_defaults", "layout"];

/** The layouts a business of this product may use (the product's list, else all). */
export function layoutsOf(product) {
  const listed = (product?.layouts || []).filter((id) => KNOWN.includes(id));
  return listed.length ? listed : [...KNOWN];
}

/** The edition that applies: the business's choice, else the one this web address belongs to, else none (""). */
export function editionOf(product, me, host = "") {
  const all = product?.editions || {};
  const chosen = me?.appearance?.edition;
  if (chosen && all[chosen]) return chosen;
  for (const [id, e] of Object.entries(all)) if ((e.hosts || []).includes(host)) return id;
  return "";
}

/** The product as this edition presents it (the product itself for "" or an edition it does not have). */
export function merged(product, id) {
  const e = product?.editions?.[id];
  if (!e) return { ...product, edition: "" };
  const out = { ...product, edition: id };
  for (const key of REPLACED) if (key in e) out[key] = e[key];
  out.theme = { ...product.theme, ...e.theme };
  out.areas = { ...product.areas, ...e.areas };
  out.words = { ...product.words, ...e.words };
  const add = e.modules_add || [], off = new Set([...(e.modules_off || []), ...add]);
  out.modules = [...add, ...(product.modules || []).filter((m) => !off.has(m))];
  out.routes_off = [...(product.routes_off || []), ...(e.routes_off || [])];
  return out;
}

/** The layout to use: the business's choice, else the edition's or product's default - only ever one it may use. */
export function layoutFor(product, me) {
  const allowed = layoutsOf(product);
  return [me?.appearance?.layout, product?.layout, "classic"].find((id) => id && allowed.includes(id)) || allowed[0];
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A label in this edition's words: "Jobs" -> "Deliveries", also inside a longer label ("Job board" -> "Delivery board").
 *  Whole words only, longest first, so "Job" never changes "Jobs" halfway. */
export function word(product, text) {
  const words = product?.words || {};
  if (typeof text !== "string" || !text) return text;
  if (text in words) return words[text];
  let out = text;
  for (const from of Object.keys(words).sort((a, b) => b.length - a.length)) {
    out = out.replace(new RegExp(`\\b${escape(from)}\\b`, "g"), words[from]);
  }
  return out;
}

/** The routes of the modules this edition uses, in its order; the first route at a path wins (an edition's own screen
 *  replaces the product's) and routes the edition leaves out are dropped. loaded: module name -> its exports. */
export function routesOf(product, loaded) {
  const off = new Set(product?.routes_off || []), seen = new Set(), out = [];
  for (const name of product?.modules || []) {
    for (const r of loaded.get(name)?.routes || []) {
      if (off.has(r.path) || seen.has(r.path)) continue;
      seen.add(r.path);
      out.push(r);
    }
  }
  return out;
}
