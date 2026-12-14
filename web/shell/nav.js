/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */

// The sidebar (pinned pages first, then grouped links with icons and area colours; groups fold away), the page title in
// the top bar with its pin star, and the user menu. In the Top bar layout the same groups also go across the top, each a
// drop-down (the sidebar stays as the phone's menu). Every label is in the words of the edition in use (appearance.js).
import { avatar, html, icon } from "../kit/index.js";
import { word } from "./appearance.js";
import { pins, folded } from "./pins.js";
import { logout, visible } from "./session.js";
import { state } from "./state.js";

/** A route's colour: a name from product.json "areas" or any CSS colour. */
export const areaOf = (r) => (r?.area && state.product?.areas?.[r.area]) || r?.area || "";

const w = (text) => word(state.product, text);
const here = () => (location.hash.split("?")[0] || "#/").slice(1) || "/";

/** The nav route that the current page belongs to (longest matching prefix). */
export function currentRoute() {
  const path = here();
  return state.routes.filter((r) => r.nav && (path === r.path || path.startsWith(r.path + "/") || (r.path === "/" && path === "/")))
    .sort((a, b) => b.path.length - a.path.length)[0];
}

const link = (r, active, n = 0) => html`<a href="#${r.path}" title="${w(r.nav)}" class="${r === active ? "on" : ""}" style="${areaOf(r) ? `--area:${areaOf(r)}` : ""}"
  ${r === active ? 'aria-current="page"' : ""}><span class="ni">${icon(r.icon || "dot")}</span>${w(r.nav)}${n ? html`<kbd>Alt ${n}</kbd>` : ""}</a>`;

/** The pages this person may open, by menu group in the product's order (pages without a group first). */
function grouped() {
  const shown = state.routes.filter((x) => x.nav && visible(x));
  const groups = new Map();
  for (const r of shown) {
    const g = r.group || "";
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(r);
  }
  // Pages without a group (Home, Approvals) come first; then the product's own order (product.json "nav_groups"), else the
  // order the modules name them in - with Setup last, whichever module brought it in first.
  const order = state.product?.nav_groups || [], seen = [...groups.keys()];
  const rank = (g) => (!g ? -1 : order.includes(g) ? order.indexOf(g) : g === "Setup" ? 1e4 : 1e3 + seen.indexOf(g));
  return { shown, sorted: [...groups.entries()].sort(([a], [b]) => rank(a) - rank(b)) };
}

function links() {
  const { shown, sorted } = grouped(), active = currentRoute();
  const pinned = pins.read().map((p) => shown.find((r) => r.path === p)).filter(Boolean);
  const top = pinned.length ? html`<div class="group pinned">${icon("star", { size: 12 })} Pinned</div>${pinned.map((r, i) => link(r, active, i + 1))}` : "";
  return [top, ...sorted.map(([g, rs]) => {
    const shut = g && folded.has(g) && !rs.includes(active);
    return html`${g ? html`<button type="button" class="group" data-fold="${g}" aria-expanded="${String(!shut)}">${w(g)}${icon("chevron", { size: 12 })}</button>` : ""}
      ${shut ? "" : rs.map((r) => link(r, active))}`;
  })];
}

/** The Top bar layout's menu: pages without a group as plain links, each group a drop-down holding its pages. */
function topLinks() {
  const { sorted } = grouped(), active = currentRoute();
  return sorted.map(([g, rs]) => g
    ? html`<details class="${rs.includes(active) ? "tn-on" : ""}"><summary>${w(g)}${icon("chevron", { size: 12 })}</summary>
        <div class="tn-menu">${rs.map((r) => link(r, active))}</div></details>`
    : html`${rs.map((r) => link(r, active))}`);
}

function drawTopnav() {
  const bar = document.querySelector("#topnav");
  if (!bar) return;
  if (document.documentElement.dataset.layout !== "topbar") { bar.innerHTML = ""; return; }
  bar.innerHTML = topLinks().map(String).join("");
  bar.querySelectorAll("details").forEach((d) => d.addEventListener("toggle", () => {   // one drop-down open at a time
    if (d.open) bar.querySelectorAll("details[open]").forEach((o) => o !== d && (o.open = false));
  }));
}

/** A click outside the top menu, or Escape, closes its open drop-down (set up once). */
function closeTopnavOutside() {
  const shut = () => document.querySelectorAll("#topnav details[open]").forEach((d) => { d.open = false; });
  document.addEventListener("click", (e) => { if (!e.target.closest?.("#topnav")) shut(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") shut(); });
}
let topnavReady = false;

function who() {
  const me = state.me;
  if (!me) return html`<a class="btn small primary" href="#/login">Log in</a>`;
  const role = me.role_label || (me.tenant ? (me.business_name || "Team") : me.role === "admin" ? "Platform operator" : me.role);
  return html`<a class="kit-me" href="#/profile" title="My profile">${avatar(me.name || me.email || "?", { photo: me.photo_id, size: 34 })}
    <span><span class="name">${me.name || ""}</span><span class="role">${role}</span></span></a>
    <button type="button" class="kit-iconbtn" id="out" aria-label="Log out" title="Log out">${icon("logout")}</button>`;
}

export function renderNav() {
  const nav = document.querySelector("#nav");
  nav.innerHTML = links().map(String).join("");
  if (!topnavReady) { topnavReady = true; closeTopnavOutside(); }
  drawTopnav();
  nav.querySelectorAll("[data-fold]").forEach((b) => b.onclick = () => { folded.toggle(b.dataset.fold); renderNav(); });
  document.querySelector("#who").innerHTML = String(who());
  document.querySelector("#out")?.addEventListener("click", logout);
  const r = currentRoute();
  const crumb = document.querySelector("#crumb");
  if (crumb) {
    crumb.style.setProperty("--area", areaOf(r) || "var(--primary)");
    const on = r && pins.has(r.path);
    crumb.innerHTML = r ? String(html`<span class="ni">${icon(r.icon || "dot")}</span>${w(r.nav)}
      <button type="button" class="pin ${on ? "on" : ""}" id="pin" aria-pressed="${String(!!on)}" title="${on ? "Unpin from the menu" : "Pin to the top of the menu"}">${icon("star", { size: 16 })}</button>`) : "";
    crumb.querySelector("#pin")?.addEventListener("click", () => { pins.toggle(r.path); renderNav(); });
  }
  document.body.classList.remove("nav-open");
}
