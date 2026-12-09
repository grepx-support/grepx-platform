/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */

// A personal dashboard: the widgets this viewer may see, in their own order and sizes, saved per viewer.
// "Customise" switches to editing: drag to reorder, resize, hide, add back hidden ones, reset.
// With a company layout (props.company, from /layouts/<place>): widgets the admin removed for everyone are gone,
// each person starts from - and resets to - the company's arrangement; an admin also gets "For everyone": save this
// arrangement for everyone, remove a widget for everyone (or put it back), reset everyone's to the product's default.
import { Component } from "../core/component.js";
import { html } from "../core/dom.js";
import { icon } from "../icons/icons.js";
import { SortableList } from "../dnd/sortable-list.js";
import { DashboardLayout, companyOf, companyStart, companyWidgets, withOff } from "./layout.js";
import { WidgetFrame } from "./widget-frame.js";

export class DashboardGrid extends Component {
  /** props: { registry: WidgetRegistry, store: {get,set,remove}, key, ctx,
   *          company?: { layout: {order,sizes,hidden,off} | null, canSet, save(layout) -> Promise, reset() -> Promise } } */
  constructor(props) {
    super(props);
    this.editing = false;
    this.all = props.registry.allowed(props.ctx);
    this.start();
  }

  start() {
    const company = this.props.company?.layout || null;
    this.defs = companyWidgets(this.all, company);
    this.layout = new DashboardLayout(this.defs, this.props.store.get(this.props.key) || companyStart(company));
  }

  get off() { return this.props.company?.layout?.off || []; }

  async everyone(next) {
    const c = this.props.company;
    c.layout = next === null ? await c.reset() : await c.save(next);
    this.start();
    this.update();
  }

  admin() {
    if (!this.editing || !this.props.company?.canSet) return "";
    const on = this.all.filter((d) => !this.off.includes(d.id)), gone = this.all.filter((d) => this.off.includes(d.id));
    return html`<div class="kit-deveryone" role="group" aria-label="For everyone">
      <b>${icon("users", { size: 15 })} For everyone</b>
      <button type="button" class="btn small" data-everyone-save title="Everyone starts from this arrangement; Reset brings them back to it">Save this layout for everyone</button>
      <label class="kit-add">${icon("eyeoff", { size: 15 })}<select data-everyone-off aria-label="Remove a widget for everyone">
        <option value="">Remove for everyone…</option>${on.map((d) => html`<option value="${d.id}">${d.title}</option>`)}</select></label>
      ${gone.map((d) => html`<button type="button" class="kit-chip" data-everyone-on="${d.id}" title="Put back for everyone">${d.title} ${icon("plus", { size: 13 })}</button>`)}
      <button type="button" class="btn small ghost" data-everyone-reset title="Back to the product's default for everyone">Reset everyone's</button></div>`;
  }

  render() {
    const hidden = this.layout.hiddenIds().map((id) => this.props.registry.get(id));
    return html`<div class="kit-dash ${this.editing ? "editing" : ""}">
      <div class="kit-dtools">
        ${this.editing && hidden.length ? html`<label class="kit-add">${icon("plus", { size: 16 })}<select data-show aria-label="Add a widget">
          <option value="">Add a widget…</option>${hidden.map((d) => html`<option value="${d.id}">${d.title}</option>`)}</select></label>` : ""}
        ${this.editing ? html`<button type="button" class="btn small" data-reset>${icon("refresh", { size: 15 })} Reset</button>` : ""}
        <button type="button" class="btn small ${this.editing ? "primary" : ""}" data-edit>${icon(this.editing ? "check" : "layout", { size: 15 })}
          ${this.editing ? "Done" : "Customise"}</button></div>
      ${this.admin()}
      ${this.editing ? html`<p class="kit-dhint">Drag tiles by their grip to reorder · ${icon("resize", { size: 13 })} changes the size · ${icon("eyeoff", { size: 13 })} hides one</p>` : ""}
      <div class="kit-dgrid"></div></div>`;
  }

  mounted() {
    const grid = this.el.querySelector(".kit-dgrid");
    for (const id of this.layout.visible()) {
      new WidgetFrame({ def: this.props.registry.get(id), size: this.layout.size(id), editing: this.editing, ctx: this.props.ctx,
        onGrow: (wid) => this.change(() => this.layout.grow(wid)), onHide: (wid) => this.change(() => this.layout.hide(wid)) }).appendTo(grid);
    }
    this.el.querySelector("[data-edit]").onclick = () => { this.editing = !this.editing; this.update(); };
    this.el.querySelector("[data-reset]")?.addEventListener("click", () => {
      this.props.store.remove(this.props.key);
      this.start();
      this.update();
    });
    const q = (s) => this.el.querySelector(s);
    q("[data-everyone-save]")?.addEventListener("click", () => this.everyone(companyOf(this.layout, this.off)));
    q("[data-everyone-reset]")?.addEventListener("click", () => this.everyone(null));
    const off = q("[data-everyone-off]");
    if (off) off.onchange = () => off.value && this.everyone(withOff(this.props.company.layout, [...this.off, off.value]));
    this.el.querySelectorAll("[data-everyone-on]").forEach((b) => { b.onclick = () => this.everyone(withOff(this.props.company.layout, this.off.filter((id) => id !== b.dataset.everyoneOn))); });
    const add = this.el.querySelector("[data-show]");
    if (add) add.onchange = () => add.value && this.change(() => this.layout.show(add.value));
    if (this.editing) {
      const sortable = new SortableList(grid, { item: ".kit-widget", axis: "xy", onChange: (ids) => this.change(() => this.layout.arrange(ids), false) });
      this.onCleanup(() => sortable.destroy());
    }
  }

  change(fn, redraw = true) {
    fn();
    this.props.store.set(this.props.key, this.layout.toJSON());
    if (redraw) this.update();
  }
}
