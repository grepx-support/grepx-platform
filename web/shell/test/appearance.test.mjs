/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */

// Editions and layouts come from configuration: which edition applies, how it changes the product, the layout chosen,
// the edition's words, and which screens it has.
import assert from "node:assert/strict";
import { test } from "node:test";
import { LAYOUTS, editionOf, layoutFor, layoutsOf, merged, routesOf, word } from "../appearance.js";

const PRODUCT = {
  name: "FleetWise", logo: "🚐", theme: { primary: "#0f766e", "primary-ink": "#fff" }, areas: { jobs: "#2563eb", billing: "#dc2626" },
  modules: ["core/auth", "fleet/jobs", "fleet/pricing", "fleet/billing"], layout: "classic", layouts: ["classic", "topbar", "simple", "nonsense"],
  editions: {
    courier: { label: "FleetWise Courier", name: "Courier", logo: "📦", theme: { primary: "#ea580c" }, layout: "topbar",
      words: { Jobs: "Deliveries", Job: "Delivery", Drivers: "Riders" }, modules_add: ["fleet/courier"], modules_off: ["fleet/pricing"],
      routes_off: ["/billing/claims"], hosts: ["courier.example.com"] },
  },
};
const as = (edition, layout = "") => ({ tenant: "t1", appearance: { edition, layout, locked: false } });

test("the business's edition applies, else the web address's, else none", () => {
  assert.equal(editionOf(PRODUCT, as("courier"), "app.example.com"), "courier");
  assert.equal(editionOf(PRODUCT, null, "courier.example.com"), "courier");
  assert.equal(editionOf(PRODUCT, null, "app.example.com"), "");
  assert.equal(editionOf(PRODUCT, as("gone"), "app.example.com"), "");       // an edition the product no longer has
  assert.equal(editionOf({ name: "No editions" }, as("courier")), "");
});

test("an edition replaces the brand, merges colours and words, and changes the modules", () => {
  const p = merged(PRODUCT, "courier");
  assert.equal(p.edition, "courier");
  assert.equal(p.name, "Courier");
  assert.equal(p.logo, "📦");
  assert.deepEqual(p.theme, { primary: "#ea580c", "primary-ink": "#fff" });
  assert.deepEqual(p.areas, PRODUCT.areas);
  assert.deepEqual(p.modules, ["fleet/courier", "core/auth", "fleet/jobs", "fleet/billing"]);   // its own first, pricing left out
  assert.deepEqual(p.routes_off, ["/billing/claims"]);
  assert.equal(PRODUCT.name, "FleetWise");                                     // the product itself is never changed
  assert.deepEqual(merged(PRODUCT, ""), { ...PRODUCT, edition: "" });
});

test("only layouts the product allows are used, the business's first", () => {
  assert.deepEqual(layoutsOf(PRODUCT), ["classic", "topbar", "simple"]);
  assert.deepEqual(layoutsOf({}), LAYOUTS.map((l) => l.id));
  assert.equal(layoutFor(PRODUCT, as("", "simple")), "simple");
  assert.equal(layoutFor(PRODUCT, as("", "compact")), "classic");              // not allowed here: the default
  assert.equal(layoutFor(merged(PRODUCT, "courier"), as("courier")), "topbar"); // the edition's default
  assert.equal(layoutFor({ layouts: ["simple"] }, null), "simple");             // the default not allowed: the first allowed
});

test("labels are in the edition's words, whole words only", () => {
  const p = merged(PRODUCT, "courier");
  assert.equal(word(p, "Jobs"), "Deliveries");
  assert.equal(word(p, "Job board"), "Delivery board");
  assert.equal(word(p, "Drivers and Jobs"), "Riders and Deliveries");
  assert.equal(word(p, "Jobsite"), "Jobsite");
  assert.equal(word(p, "Billing"), "Billing");
  assert.equal(word(PRODUCT, "Jobs"), "Jobs");
  assert.equal(word(p, ""), "");
});

test("an edition's screen replaces the product's at the same path; routes it leaves out are gone", () => {
  const loaded = new Map([
    ["fleet/courier", { routes: [{ path: "/", nav: "Today" }] }],
    ["core/auth", { routes: [{ path: "/login" }] }],
    ["fleet/jobs", { routes: [{ path: "/", nav: "Home" }, { path: "/jobs", nav: "Jobs" }] }],
    ["fleet/billing", { routes: [{ path: "/billing", nav: "Billing" }, { path: "/billing/claims", nav: "Claims" }] }],
    ["fleet/pricing", { routes: [{ path: "/pricing", nav: "Pricing" }] }],
  ]);
  const paths = (p) => routesOf(p, loaded).map((r) => `${r.path}=${r.nav || ""}`);
  assert.deepEqual(paths(merged(PRODUCT, "courier")), ["/=Today", "/login=", "/jobs=Jobs", "/billing=Billing"]);
  assert.deepEqual(paths(PRODUCT), ["/login=", "/=Home", "/jobs=Jobs", "/pricing=Pricing", "/billing=Billing", "/billing/claims=Claims"]);
  assert.deepEqual(routesOf({ modules: ["missing"] }, loaded), []);
});
