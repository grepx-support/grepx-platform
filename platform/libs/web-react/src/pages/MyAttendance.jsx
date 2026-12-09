/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// My attendance (everyone's own page): my month day by day, its totals, and a correction for a day I got wrong -
// it waits for my manager's yes (Approvals).
import { useState } from "react";
import { openPanel } from "../drawer.jsx";
import { KpiRow, PageHead } from "../kit.jsx";
import { Loaded, useLoad } from "../hooks.jsx";
import { api } from "../shell.js";
import { hours, look, weekday, weekend } from "./attendance.js";
import { Legend, MonthNav } from "./Attendance.jsx";
import { FixDay } from "./FixDay.jsx";

export function MyAttendance() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const load = useLoad(() => api(`/attendance/my?month=${month}`), [month]);
  const fix = (d) => openPanel({ title: "Correct a day", width: "min(440px, 96vw)" }, FixDay, { date: d, done: load.reload });
  return (
    <Loaded state={load}>{(a) => (
      <>
        <PageHead title="My attendance" icon="calendar" subtitle="Your days this month - tap one to ask for a correction." actions={<MonthNav month={a.month} go={setMonth} />} />
        <KpiRow items={[{ label: "Days present", value: a.totals.present, icon: "check" }, { label: "Hours", value: a.totals.hours, icon: "clock" },
          { label: "Late", value: a.totals.late, icon: "clock", tone: a.totals.late ? "warn" : "" }, { label: "Leave days", value: a.totals.leave, icon: "calendar" }]} />
        <Legend />
        <div className="k-attcal">{a.days.map((d) => { const [code, label, tone] = look(a.mine[d]); return (
          <button type="button" key={d} className={`k-attday ${tone}${weekend(d) ? " we" : ""}`} aria-label={`${d} ${label || "nothing"}`} onClick={() => fix(d)}>
            <small>{weekday(d)} {d.slice(8)}</small><b>{code}</b><small>{hours(a.mine[d]?.m)}</small></button>); })}</div>
      </>
    )}</Loaded>
  );
}
