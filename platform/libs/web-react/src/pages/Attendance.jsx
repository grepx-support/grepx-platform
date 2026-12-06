/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Team attendance by month (every product with Roster): one row per person, one cell per day - present, late, leave,
// absent from a published shift, or no clock-out - with the month's totals. Click a cell to correct that day.
import { useState } from "react";
import { openPanel } from "../drawer.jsx";
import { Empty, KpiRow, PageHead } from "../kit.jsx";
import { Loaded, useLoad } from "../hooks.jsx";
import { api } from "../shell.js";
import { STATES, hours, look, shift, weekday, weekend } from "./attendance.js";
import { FixDay } from "./FixDay.jsx";

export function MonthNav({ month, go }) {
  return (<div className="row k-monthnav"><button type="button" className="btn small" aria-label="Previous month" onClick={() => go(shift(month, -1))}>‹</button>
    <b>{new Date(`${month}-01T00:00:00Z`).toLocaleString(undefined, { month: "long", year: "numeric", timeZone: "UTC" })}</b>
    <button type="button" className="btn small" aria-label="Next month" onClick={() => go(shift(month, 1))}>›</button></div>);
}

export const Legend = () => (
  <p className="small k-legend">{Object.values(STATES).map(([code, label, tone]) => <span key={code}><i className={`k-att ${tone}`}>{code}</i> {label}</span>)}</p>);

export function Attendance() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const load = useLoad(() => api(`/attendance?month=${month}`), [month]);
  const fix = (p, d) => openPanel({ title: "Correct attendance", width: "min(440px, 96vw)" }, FixDay, { date: d, employee_id: p.id, name: p.name, done: load.reload });
  return (
    <Loaded state={load}>{(a) => {
      const sum = (k) => a.people.reduce((n, p) => n + p.totals[k], 0);
      return (
        <>
          <PageHead title="Attendance" icon="calendar" subtitle="Who came, when, and what needs fixing - click a day to correct it." actions={<MonthNav month={a.month} go={setMonth} />} />
          <KpiRow items={[{ label: "Days present", value: sum("present"), icon: "check" }, { label: "Late", value: sum("late"), icon: "clock", tone: sum("late") ? "warn" : "" },
            { label: "Absent from shift", value: sum("absent"), icon: "alert", tone: sum("absent") ? "bad" : "" }, { label: "No clock-out", value: sum("open"), icon: "clock", tone: sum("open") ? "warn" : "" }]} />
          <Legend />
          {a.people.length ? (
            <div className="k-attgrid-wrap"><table className="k-attgrid">
              <thead><tr><th>Person</th>{a.days.map((d) => <th key={d} className={weekend(d) ? "we" : ""}>{weekday(d)}<br />{d.slice(8)}</th>)}<th>Hours</th></tr></thead>
              <tbody>{a.people.map((p) => (
                <tr key={p.id}><th><b>{p.name}</b><small className="muted"> {p.department}</small></th>
                  {a.days.map((d) => { const [code, label, tone] = look(p.days[d]); return (
                    <td key={d} className={weekend(d) ? "we" : ""}><button type="button" className={`k-att ${tone}${p.days[d]?.fixed ? " fixed" : ""}`}
                      title={`${p.name} ${d}: ${label || "nothing"} ${hours(p.days[d]?.m)}`} aria-label={`${p.name} ${d} ${label || "nothing"}`} onClick={() => fix(p, d)}>{code}</button></td>); })}
                  <td>{p.totals.hours}</td></tr>))}</tbody>
            </table></div>) : <Empty icon="calendar" title="Nobody on the team yet" />}
        </>
      );
    }}</Loaded>
  );
}
