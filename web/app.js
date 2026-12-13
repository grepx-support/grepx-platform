/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */

// Shared web shell for every GrepX product. A product = product.json (brand, colours, areas, modules); modules live in
// modules/core (all products) and the product's own folder. This file only wires the parts together and starts the app;
// each part is its own file under shell/ (state, api, session, nav, router, toast) and the UI kit is under kit/.
import { enableTilt, esc, LocalStore, Theme, ThemeMenu } from "./kit/index.js";
import { api, onUnauthorized, run } from "./shell/api.js";
import { renderEnv } from "./shell/env.js";
import { setupMini } from "./shell/mini.js";
import { renderNav } from "./shell/nav.js";
import { route } from "./shell/router.js";
import { editionOf, layoutFor, merged, routesOf, word as inWords } from "./shell/appearance.js";
import { can, loadMe, login, logout, onSessionChange } from "./shell/session.js";
import { state } from "./shell/state.js";
import { startAssistant } from "./shell/assistant/index.js";
import { startBell } from "./shell/bell.js";
import { startExpand } from "./shell/expand.js";
import { startFinder } from "./shell/finder/index.js";
import { startTabbar } from "./shell/tabbar.js";
import { setupInstall } from "./shell/install.js";
import { enterSupport, exitSupport, supportBanner } from "./shell/support.js";
import { toast } from "./shell/toast.js";

// The API every module has always imported from "../../app.js".
export { api, can, enterSupport, esc, exitSupport, loadMe, login, logout, renderNav, run, state, toast };

export const store = new LocalStore(`grepx.${location.host}`);
export const theme = new Theme(store);
/** A label in the words of the edition in use ("Jobs" -> "Deliveries"); screens may wrap their titles in it. */
export const word = (text) => inWords(state.product, text);

function brand(p) {
  document.title = p.name;
  theme.configure({ palettes: p.palettes, palette: p.palette, vars: p.theme, mode: p.mode });   // its colours = the "brand" palette
  theme.apply();
  renderEnv(p.environment);                               // the server's environment (GREPX_ENV) as a badge in the top bar
  document.querySelectorAll("link[data-product-style]").forEach((l) => l.remove());   // another edition's, after a switch
  for (const href of p.styles || []) {                    // a product's own stylesheet(s), e.g. "kitchen/kitchen.css"
    const link = document.createElement("link");
    Object.assign(link, { rel: "stylesheet", href: new URL(`./modules/${href}`, import.meta.url).href });   // same build as this file
    link.dataset.productStyle = "";
    document.head.append(link);
  }
  const mark = p.mark ? `<img src="${esc(p.mark)}" alt="">` : esc(p.logo || "");     // the product's drawn mark (product.json "mark", an svg) or its logo character
  for (const brand of document.querySelectorAll("#brand, #topbrand")) {               // the menu's, and the top bar's (Top bar layout)
    brand.innerHTML = `<span class="logo">${mark}</span><span>${esc(p.name)}<small>${esc(p.tagline || "")}</small></span>`;
    brand.title = p.tagline || p.name;
  }
}

/** The layout on the page (shell/appearance.js LAYOUTS), remembered so index.html sets it before the first paint. */
function applyLayout(layout) {
  document.documentElement.dataset.layout = layout;
  store.set("layout", layout);
}

/** The edition and layout for this user (null: nobody signed in) applied to the page; true when either changed. */
function appear(me) {
  const product = merged(state.base, editionOf(state.base, me, location.host));
  const layout = layoutFor(product, me);
  const changed = !state.product || product.edition !== state.product.edition || layout !== state.layout;
  state.product = product;
  if (changed) {
    state.layout = layout;
    brand(product);
    applyLayout(layout);
    themeColour();
  }
  return changed;
}

/** The phone's browser bar takes the palette's main colour. */
function themeColour() {
  const c = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", c || state.product?.theme?.primary || "#4f46e5");
}

function frame() {
  new ThemeMenu({ theme }).mount(document.querySelector("#theme"));
  theme.on("change", themeColour);
  enableTilt(".kit-tilt, .kit-kpi");
  const open = () => document.body.classList.toggle("nav-open");
  document.querySelector("#menu").onclick = open;
  setupMini(store);                                         // the menu as icons only: more room for the page, remembered
  document.querySelector(".scrim").onclick = open;
}

/** An optional part that fails to start is reported, never allowed to stop the app. */
function safely(what, start) {
  try { start(); } catch (e) { console.error(`${what} did not start`, e); }
}

const loaded = new Map();                                 // module name -> its exports (a module that failed: no routes)

/** Downloads the modules not loaded yet, all at once. One that fails never blanks the app: a banner names it. */
async function load(names) {
  const need = names.filter((name) => !loaded.has(name));
  const tries = await Promise.allSettled(need.map((name) => import(`/assets/modules/${name}.js`)));
  const failed = [];
  tries.forEach((t, i) => {
    if (t.status === "rejected") { failed.push(need[i]); console.error(`module ${need[i]} did not load`, t.reason); }
    loaded.set(need[i], t.status === "fulfilled" ? t.value : {});
  });
  if (failed.length) moduleBanner(failed);
}

/** The routes of the edition in use (shell/appearance.js routesOf), kept in the one list every part reads. */
function arrange() {
  state.routes.splice(0, state.routes.length, ...routesOf(state.product, loaded));
}

function moduleBanner(names) {
  const bar = document.createElement("div");
  bar.className = "support-bar kit-loadfail";
  bar.setAttribute("role", "alert");
  bar.textContent = `Some parts of the app could not load (${names.join(", ")}). The rest works - ask your administrator to update the server.`;
  document.querySelector(".main")?.prepend(bar);
}

async function boot() {
  theme.apply();
  state.base = window.GREPX_PRODUCT || await (await fetch("/product.json")).json();   // the page carries it (one round trip less)
  appear(null);                                       // before sign-in: the edition of this web address, if any
  setupInstall(state.product.name);                   // installable on phones (every feature), offline page
  frame();
  // All modules download at once (not one after another); routes keep product.json's order. One module that fails to
  // load (an old or missing file on the server) never blanks the app: the rest works and a banner names what failed.
  await load(state.product.modules);
  arrange();
  const modules = [...loaded.values()];
  // A sign-in, sign-out or support visit can switch the edition (its modules, routes, name and words) and the layout.
  // Registered first, so the menu and the rest redraw with the new ones.
  let started = false;
  onSessionChange((me) => {
    if (!appear(me)) return;
    arrange();
    const missing = state.product.modules.filter((name) => !loaded.has(name));
    if (missing.length) load(missing).then(() => { arrange(); renderNav(); if (started) route(); });
    else if (started) route();
  });
  safely("search", () => startFinder(modules, store, document.querySelector("#find")));
  safely("chart expand", () => startExpand());
  safely("assistant", () => startAssistant(modules));
  safely("tab bar", () => onSessionChange(startTabbar()));
  safely("bell", () => onSessionChange(startBell(document.querySelector("#bell"))));
  onSessionChange(renderNav);
  onSessionChange(supportBanner);
  onUnauthorized(async () => { if (!(await exitSupport())) logout(); });   // an expired support session goes back, not out
  await loadMe();
  started = true;
  window.addEventListener("hashchange", route);
  route();
}
boot();
