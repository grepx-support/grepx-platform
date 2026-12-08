/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A page's code fetched when the page is opened, not with every page: a module's route list stays small (paths, nav,
// keywords) and its screens load on demand.  render: lazyPage(() => import("./team/roster.js"), "rosterPage")
export const lazyPage = (load, name) => async (...args) => (await load())[name](...args);
