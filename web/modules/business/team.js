/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
import { lazyPage } from "../../shell/lazy.js";

// Team: people across the places (team/list, team/person), the roster (team/roster), leave (team/leave), payroll (team/payroll, pay-settings, payslip), clock in / out (team/clock).

const boss = { area: "team", auth: "staff", tenant: true, perm: ["manage_people", "manage_business"] };
export const routes = [
  { ...boss, path: "/team", feature: "team", nav: "Team", key: "t", icon: "users", group: "People", render: lazyPage(() => import("./team/list.js"), "teamPage"), keywords: "employees staff people hr documents licence" },
  { ...boss, path: "/team/person", feature: "team", render: lazyPage(() => import("./team/person.js"), "personPage"), keywords: "employee profile" },
  { ...boss, path: "/roster", feature: "roster", nav: "Roster", icon: "calendar", group: "People", render: lazyPage(() => import("./team/roster.js"), "rosterPage"), keywords: "roster shifts schedule week rota" },
  { ...boss, path: "/leave", feature: "leave", nav: "Leave", icon: "inbox", group: "People", render: lazyPage(() => import("./team/leave.js"), "leavePage"), keywords: "leave holiday vacation sick absence approve balance" },
  { ...boss, perm: "manage_business", path: "/payroll", nav: "Payroll", icon: "coin", group: "People", render: lazyPage(() => import("./team/payroll.js"), "payrollPage"), keywords: "payroll salary wages payslip pf esi cpf super tax" },
  { ...boss, perm: "manage_business", path: "/payroll/settings", render: lazyPage(() => import("./team/pay-settings.js"), "paySettingsPage"), keywords: "payroll country tax rates pf esi cpf super payg tds settings" },
  { path: "/clock", feature: "roster", nav: "Clock in / out", icon: "clock", group: "People", area: "team", auth: "staff", tenant: true, render: lazyPage(() => import("./team/clock.js"), "clockPage"), keywords: "clock in out attendance pin" },
];
