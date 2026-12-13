/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */

// How the app looks, chosen without code (shell/appearance.js has the rules, product.json the editions):
//   #/setup/appearance     the business owner picks a layout for everyone in the business (unless GrepX locked it)
//   #/platform/appearance  the platform operator gives each business an edition and a layout, and can lock them
// Any product switches these on by listing "core/appearance" in product.json "modules".
import { api, loadMe, run, state } from "../../app.js";
import { html, icon, pageHead, pill } from "../../kit/index.js";
import { LAYOUTS } from "../../shell/appearance.js";

const AREA = "#6366f1";
const layoutsFrom = (ids) => LAYOUTS.filter((l) => ids.includes(l.id));

/** A small drawing of a layout: where the menu is, the page, the bottom bar. */
const sketch = (id) => html`<span class="ap-sketch ap-${id}" aria-hidden="true"><i class="ap-menu"></i><i class="ap-top"></i><i class="ap-page"></i><i class="ap-tabs"></i></span>`;

function layoutCard(l, current, locked) {
  const on = l.id === current;
  return html`<label class="ap-card ${on ? "on" : ""} ${locked ? "off" : ""}">
    <input type="radio" name="layout" value="${l.id}" ${on ? "checked" : ""} ${locked ? "disabled" : ""}>
    ${sketch(l.id)}
    <span class="ap-text"><b>${l.label}${on ? html` ${pill("in use", "good")}` : ""}</b><small>${l.about}</small></span>
  </label>`;
}

async function setup(el) {
  const d = await api("/appearance");
  const current = d.layout || state.layout || "classic";
  const edition = d.editions.find((e) => e.id === d.edition);
  el.innerHTML = String(html`${pageHead({ title: "Appearance", icon: "layout", area: AREA,
      subtitle: "How the app looks for everyone in your business. Each person still picks light or dark and colours from the top bar." })}
    ${d.edition && edition ? html`<section class="card ap-edition">${icon("sparkle", { size: 18 })}<div><b>${edition.label}</b>
      <p class="muted small">Your edition of the app, set up for you by GrepX: its name, words and menu.</p></div></section>` : ""}
    ${d.locked ? html`<p class="card ap-note">${icon("lock", { size: 16 })} GrepX has set the layout for your business. Ask GrepX support to change it.</p>` : ""}
    <form class="ap-form" data-form>
      <fieldset class="ap-grid" ${d.locked ? "disabled" : ""}><legend>Layout</legend>
        ${layoutsFrom(d.layouts).map((l) => layoutCard(l, current, d.locked))}</fieldset>
      ${d.can_set ? html`<p><button class="btn primary" type="submit">Save for everyone</button></p>` : ""}
    </form>`);
  el.querySelectorAll("input[name=layout]").forEach((r) => r.addEventListener("change", () => {
    el.querySelectorAll(".ap-card").forEach((c) => c.classList.toggle("on", c.contains(r) && r.checked));
  }));
  el.querySelector("[data-form]").onsubmit = async (e) => {
    e.preventDefault();
    const layout = new FormData(e.target).get("layout");
    if (await run(() => api("/appearance", { method: "PUT", body: { layout } }), "Saved - everyone in the business sees it on their next page")) {
      await loadMe();                                       // the new layout on this page now
      setup(el);
    }
  };
}

const options = (list, chosen, first) => html`${first ? html`<option value="">${first}</option>` : ""}
  ${list.map((o) => html`<option value="${o.id}" ${o.id === chosen ? "selected" : ""}>${o.label}</option>`)}`;

function row(b, d) {
  const layouts = layoutsFrom(d.layouts);
  return html`<tr data-b="${b.id}">
    <td><b>${b.name}</b>${b.closed ? html` ${pill("closed")}` : ""}</td>
    <td><select data-edition aria-label="Edition of ${b.name}">${options(d.editions, b.edition)}</select></td>
    <td><select data-layout aria-label="Layout of ${b.name}">${options(layouts, b.layout, "The business chooses")}</select></td>
    <td><label class="ap-lock"><input type="checkbox" data-locked ${b.locked ? "checked" : ""}> Business cannot change it</label></td>
    <td><button class="btn small" data-save>Save</button></td></tr>`;
}

async function platform(el) {
  const d = await api("/platform/appearance");
  el.innerHTML = String(html`${pageHead({ title: "Appearance", icon: "sparkle", area: AREA,
      subtitle: "Each business's edition (the app presented as another product: name, logo, words, menu) and layout. Locked: the business cannot change its layout." })}
    <section class="card ap-editions"><h2>Editions in this product</h2>
      <p class="muted small">Editions are set up in the product's configuration (product.json "editions"); here each business gets one.</p>
      <ul>${d.editions.map((e) => html`<li><b>${e.label}</b>${e.id ? html` <code>${e.id}</code>` : html` <span class="muted">(the product itself)</span>`}
        ${(e.hosts || []).length ? html` <span class="muted small">- before sign-in at ${e.hosts.join(", ")}</span>` : ""}</li>`)}</ul></section>
    <section class="card"><table class="ap-table"><thead><tr><th>Business</th><th>Edition</th><th>Layout</th><th>Lock the layout</th><th></th></tr></thead>
      <tbody>${d.businesses.map((b) => row(b, d))}</tbody></table>
      ${d.businesses.length ? "" : html`<p class="muted">No businesses yet.</p>`}</section>`);
  el.querySelectorAll("[data-save]").forEach((button) => button.onclick = async () => {
    const tr = button.closest("tr");
    const body = { edition: tr.querySelector("[data-edition]").value, layout: tr.querySelector("[data-layout]").value,
      locked: tr.querySelector("[data-locked]").checked };
    await run(() => api(`/platform/appearance/${encodeURIComponent(tr.dataset.b)}`, { method: "PUT", body }), "Saved - the business sees it on its next page");
  });
}

export const routes = [
  { path: "/setup/appearance", nav: "Appearance", icon: "layout", group: "Setup", area: AREA, auth: "staff", perm: "manage_business", tenant: true,
    keywords: "layout look theme menu top bar compact simple design edition", render: setup },
  { path: "/platform/appearance", nav: "Appearance", icon: "sparkle", group: "Platform", area: AREA, auth: "admin", platform: true,
    keywords: "edition layout white label brand look per business lock", render: platform },
];
