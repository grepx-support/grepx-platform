/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */

// On a phone: a bar of big buttons at the bottom of the screen for the jobs done most, plus "More" for the menu.
// The product names them (product.json "mobile_tabs": [{label, icon, href, perm?}]); a person sees only those their role
// allows. Hidden on wider screens (ui.css), except in the Simple layout (kit/css/layouts.css). Labels in the edition's words.
import { html, icon } from "../kit/index.js";
import { word } from "./appearance.js";
import { allowed, visible } from "./session.js";
import { state } from "./state.js";

export function startTabbar() {
  const bar = document.createElement("nav");
  bar.className = "kit-tabbar";
  bar.setAttribute("aria-label", "Main");
  document.body.append(bar);
  const draw = () => {
    const tabs = (state.product?.mobile_tabs || []).filter((t) => !t.perm || allowed({ auth: "staff", perm: t.perm }));
    bar.hidden = !(state.me && state.me.tenant) || !tabs.length;
    const here = location.hash.split("?")[0] || "#/";
    const tabPaths = new Set(tabs.map((t) => (t.href || "").replace(/^#/, "")));
    const extras = (state.routes || []).some((r) => r.nav && visible(r) && !tabPaths.has(r.path));
    bar.innerHTML = String(html`${tabs.slice(0, 4).map((t) => html`<a href="${t.href}" class="${here === t.href ? "on" : ""}">${icon(t.icon, { size: 22 })}<span>${word(state.product, t.label)}</span></a>`)}
      ${extras ? html`<button type="button" data-more>${icon("menu", { size: 22 })}<span>More</span></button>` : ""}`);
    bar.querySelector("[data-more]")?.addEventListener("click", () => document.body.classList.toggle("nav-open"));
  };
  window.addEventListener("hashchange", draw);
  return draw;
}
