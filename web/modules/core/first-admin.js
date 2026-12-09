/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */

// The first admin of a new install, from the browser (grepx_bff.first_admin): offered on the log-in page only while the
// site has no admin; needs the setup code the server shows its operator (scripts/run.sh admin-code).
import { api, esc, toast } from "../../app.js";

const ask = () => api("/setup/first-admin").catch(() => ({ needed: false }));

/** On the log-in page: a quiet link, only while there is no admin. */
export async function offerFirstAdmin(el) {
  if (el && (await ask()).needed) el.innerHTML = '<p class="muted">New install? <a href="#/first-admin">Set up the admin</a></p>';
}

export async function firstAdmin(el) {
  const { needed, phone_help: help } = await ask();
  if (!needed) {
    el.innerHTML = '<div class="card kit-narrow"><h1>Admin already set up</h1><p class="muted">This site has an admin.</p><p><a class="btn primary" href="#/login">Log in</a></p></div>';
    return;
  }
  el.innerHTML = `<div class="card kit-narrow"><h1>Set up the admin</h1>
    <p class="muted">The admin runs this site: companies, users and settings. On the server, <code>scripts/run.sh admin-code</code> shows the setup code
    (deploy.sh prints it too).</p>
    <form id="f"><label>Setup code</label><input name="code" required autocomplete="off" placeholder="XXXXX-XXXXX" maxlength="16">
    <label>Your name</label><input name="name" required minlength="2" autocomplete="name">
    <label>Email</label><input name="email" type="email" required autocomplete="email">
    <label>Mobile</label><input name="phone" type="tel" required autocomplete="tel" placeholder="+65 9123 4567">
    <p class="muted small">${esc(help || "")} Writing it with + and the country code always works.</p>
    <label>Password (8+)</label><input name="password" type="password" minlength="8" required autocomplete="new-password">
    <p><button class="btn primary">Create the admin</button> <a href="#/login">Back to log in</a></p></form></div>`;
  el.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    try {
      await api("/setup/first-admin", { method: "POST", body });
      toast("Admin ready - log in with that email and password.");
      location.hash = "#/login";
    } catch (err) {
      toast(`${err.message}${err.detail ? ` ${err.detail}` : ""}`);       // the detail says what a phone number looks like here
    }
  };
}
