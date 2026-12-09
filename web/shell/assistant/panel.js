/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */

// The chat window: a glowing button bottom-right, a panel with the conversation (kept for this browser tab), a typing
// indicator, suggestion chips and the box to type in. Ctrl+J (or Cmd+J) opens and closes it. A file can go with a
// message (the file button, or drop it on the panel): the skill that handles such files gets it (an Excel to load...).
import { html, icon } from "../../kit/index.js";
import { api } from "../api.js";
import { replyView } from "./view.js";

const KEY = "assistant.chat";
const kept = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || "[]"); } catch (e) { return []; } };
const keep = (log) => { try { sessionStorage.setItem(KEY, JSON.stringify(log.slice(-40))); } catch (e) { /* storage unavailable */ } };
const MAX_FILE = 25 * 1024 * 1024;
const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
/** A file as the API takes it: {name, size, data: "data:...;base64,..."}. */
const asData = (f) => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok({ name: f.name, size: f.size, data: r.result }); r.onerror = () => bad(r.error); r.readAsDataURL(f); });

export class ChatPanel {
  constructor(brain, { name = "Assistant", greeting = "Hi! Ask me anything about your business." } = {}) {
    Object.assign(this, { brain, name, greeting, log: kept() });
    this.el = document.createElement("div");
    this.el.className = "as-root";
    this.el.innerHTML = html`<button type="button" class="as-fab" aria-label="Open the assistant (Ctrl+J)" title="Ask me (Ctrl+J)">${icon("sparkle", { size: 24 })}</button>
      <section class="as-panel" role="dialog" aria-label="${name}" hidden>
        <header><span class="as-av">${icon("sparkle", { size: 18 })}</span><div><b>${name}</b><small>Answers from your live data</small></div>
          <button type="button" class="kit-iconbtn small" data-clear title="New conversation" aria-label="New conversation">${icon("refresh", { size: 15 })}</button>
          <button type="button" class="kit-iconbtn small" data-close aria-label="Close">${icon("x", { size: 16 })}</button></header>
        <div class="as-log" aria-live="polite"></div>
        <div class="as-file" hidden></div>
        <form class="as-ask"><label class="as-attach" title="Attach a file (Excel, CSV)">${icon("file", { size: 17 })}<input type="file" accept=".xlsx,.xlsm,.csv" hidden aria-label="Attach a file"></label>
          <input name="q" autocomplete="off" placeholder="Ask, tell me what to do, or attach a file…" aria-label="Your question">
          <button class="as-send" aria-label="Send">${icon("send", { size: 17 })}</button></form></section>`.text;
    this.panel = this.el.querySelector(".as-panel");
    this.list = this.el.querySelector(".as-log");
    this.input = this.el.querySelector("input[name=q]");
    this.picker = this.el.querySelector("input[type=file]");
    this.chip = this.el.querySelector(".as-file");
    this.file = null;
    this.wire();
  }

  wire() {
    this.el.querySelector(".as-fab").onclick = () => this.toggle();
    this.el.querySelector("[data-close]").onclick = () => this.toggle(false);
    this.el.querySelector("[data-clear]").onclick = () => { this.log = []; keep(this.log); this.brain.forget(); this.paint(); };
    this.el.querySelector("form").onsubmit = (e) => { e.preventDefault(); this.ask(this.input.value); };
    this.picker.onchange = () => { if (this.picker.files[0]) this.attach(this.picker.files[0]); this.picker.value = ""; };
    this.chip.onclick = (e) => { if (e.target.closest("[data-unattach]")) this.attach(null); };
    this.panel.addEventListener("dragover", (e) => { if (e.dataTransfer?.types?.includes("Files")) { e.preventDefault(); this.panel.classList.add("as-drop"); } });
    this.panel.addEventListener("dragleave", (e) => { if (!this.panel.contains(e.relatedTarget)) this.panel.classList.remove("as-drop"); });
    this.panel.addEventListener("drop", (e) => { e.preventDefault(); this.panel.classList.remove("as-drop"); if (e.dataTransfer.files[0]) this.attach(e.dataTransfer.files[0]); });
    this.list.addEventListener("click", (e) => {
      const ask = e.target.closest("[data-ask]"), go = e.target.closest("[data-do]"), no = e.target.closest("[data-dont]");
      if (go) this.act(Number(go.dataset.do));
      else if (no) { this.log[Number(no.dataset.dont)].reply.confirm.state = "no"; keep(this.log); this.paint(); }
      else if (ask) this.ask(ask.dataset.ask);
      else if (e.target.closest("a[href^='#']") && innerWidth < 760) this.toggle(false);
    });
    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") { e.preventDefault(); this.toggle(); }
      if (e.key === "Escape" && !this.panel.hidden) this.toggle(false);
    });
  }

  toggle(show = this.panel.hidden) {
    this.panel.hidden = !show;
    this.el.classList.toggle("open", show);
    if (!show) return;
    this.el.querySelector(".as-attach").hidden = !this.brain.usable().some((s) => s.file);    // only where a skill this person may use takes files
    if (!this.log.length) this.log.push({ who: "bot", reply: { text: this.greeting, chips: this.brain.suggestions(6) } });
    this.paint();
    this.input.focus();
  }

  paint(thinking = false) {
    const fresh = this.log.length - (thinking ? 1 : 2);                        // only the newest messages slide in
    this.list.innerHTML = this.log.map((m, i) => {
      const bubble = m.who === "me" ? `<div class="as-me">${html`${m.text}`.text}</div>` : String(replyView(m.reply, i));
      return i < fresh ? bubble.replace(/class="as-(me|reply)/, 'class="as-old as-$1') : bubble;
    }).join("") + (thinking ? '<div class="as-typing"><i></i><i></i><i></i></div>' : "");
    this.list.scrollTop = this.list.scrollHeight;
  }

  /** The person said "Do it": run the action the reply described (the app's own API), show what happened. */
  async act(at) {
    const c = this.log[at]?.reply?.confirm;
    if (!c || c.state) return;
    c.state = "running";
    this.paint();
    try {
      const out = await api(c.path, { method: c.method || "POST", body: c.body || {} });
      Object.assign(c, { state: "done", result: typeof c.done === "string" ? c.done : (out && out.message) || "Done", error: "" });
      this.brain.forget();                                     // answers made before the change are out of date
      if (c.go) location.hash = c.go;
    } catch (e) {
      Object.assign(c, { state: "", error: e.message || "That did not work" });
    }
    keep(this.log);
    this.paint();
  }

  /** A file to send with the next message (null: none). */
  attach(f) {
    if (f && f.size > MAX_FILE) { this.file = null; this.chip.hidden = false; this.chip.innerHTML = html`<span class="bad">${f.name} is larger than 25 MB</span>`.text; return; }
    this.file = f;
    this.chip.hidden = !f;
    this.chip.innerHTML = f ? html`${icon("file", { size: 14 })}<b>${f.name}</b><small>${kb(f.size)}</small><button type="button" class="kit-iconbtn small" data-unattach aria-label="Remove the file">${icon("x", { size: 13 })}</button>`.text : "";
    if (f && !this.input.value) this.input.placeholder = "Say what to do with it - or just press Send";
    this.input.focus();
  }

  async ask(text) {
    const f = this.file;
    const q = String(text || "").trim() || (f ? `Load ${f.name}` : "");
    if (!q) return;
    this.input.value = "";
    this.input.placeholder = "Ask, tell me what to do, or attach a file…";
    this.attach(null);
    this.log.push({ who: "me", text: f ? `${q} (${f.name})` : q });
    this.paint(true);
    let file = null;
    try { file = f ? await asData(f) : null; } catch (e) { file = null; }
    const [reply] = await Promise.all([this.brain.answer(q, file), new Promise((r) => setTimeout(r, 380))]);   // a beat to "think"
    this.log.push({ who: "bot", reply });
    keep(this.log);
    this.paint();
    if (reply.go) location.hash = reply.go;
  }
}
