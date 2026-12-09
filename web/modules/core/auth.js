/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */

// Login, forgot and reset password — identical for every product (common auth-service). A new install with no admin
// yet offers "Set up the admin" (first-admin.js).
import { api, esc, run, state } from "../../app.js";
import { firstAdmin, offerFirstAdmin } from "./first-admin.js";
import { back, buttons, finish } from "./signin.js";

export const routes = [
  { path: "/login", render: (el) => {
    el.innerHTML = `<div class="card" style="max-width:420px;margin:auto"><h1>Log in</h1><p class="muted">One login for ${esc(state.product.name)} — you'll see what's meant for you.</p>
      <form id="f"><label>Email</label><input name="email" type="email" required><label>Password</label><input name="password" type="password" required>
      <label class="check"><input type="checkbox" name="remember"> Keep me signed in for 7 days</label>
      <p><button class="btn primary">Log in</button> <a href="#/forgot">Forgot password?</a></p></form><div id="sso"></div>
      ${state.product.signup === false ? "" : state.product.signup === "business" ? '<p class="muted">New here? <a href="#/signup">Start your business - free</a></p>'
        : '<p class="muted">New here? <a href="#/register">Create an account</a></p>'}<div id="first"></div></div>`;
    el.querySelector("#f").onsubmit = async (e) => {
      e.preventDefault(); const f = new FormData(e.target);
      const s = await run(() => api("/auth/login", { method: "POST", body: { email: f.get("email"), password: f.get("password"), remember: !!f.get("remember") } }));
      finish(el, s);
    };
    buttons(el.querySelector("#sso"), el.querySelector("#f"));
    offerFirstAdmin(el.querySelector("#first"));
  } },
  { path: "/first-admin", render: firstAdmin },
  { path: "/sso", render: back },
  { path: "/forgot", render: (el) => {
    el.innerHTML = `<div class="card" style="max-width:420px;margin:auto"><h1>Reset your password</h1><form id="f"><label>Email</label><input name="email" type="email" required><p><button class="btn primary">Send reset link</button></p></form></div>`;
    el.querySelector("#f").onsubmit = (e) => { e.preventDefault(); run(() => api("/auth/forgot", { method: "POST", body: { email: new FormData(e.target).get("email") } }), "If that email is registered, a link is on its way."); };
  } },
  { path: "/reset/:token", render: (el, { args }) => {
    el.innerHTML = `<div class="card" style="max-width:420px;margin:auto"><h1>New password</h1><form id="f"><label>New password (8+)</label><input name="p" type="password" minlength="8" required><p><button class="btn primary">Save</button></p></form></div>`;
    el.querySelector("#f").onsubmit = async (e) => { e.preventDefault(); if (await run(() => api("/auth/reset", { method: "POST", body: { token: args[0], password: new FormData(e.target).get("p") } }), "Password saved — log in.")) location.hash = "#/login"; };
  } },
];
