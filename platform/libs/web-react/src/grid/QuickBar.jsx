/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The quick filter chips above a grid, one line per group, each chip with its count (quick.js). A group with many chips
// (the days of a month) scrolls sideways. Chips are buttons with aria-pressed: keyboard and screen readers work.
import { toggle } from "./quick.js";

export function QuickBar({ groups, on, counts, onChange }) {
  if (!groups?.length) return null;
  return (
    <div className="gx-quick" role="toolbar" aria-label="Quick filters">
      {groups.map((g) => (
        <div key={g.id} className={`gx-quick-row ${g.items.length > 8 ? "many" : ""}`} role="group" aria-label={g.label}>
          <small className="gx-quick-label">{g.label}</small>
          <div className="gx-quick-chips">
            {g.one && (on[g.id] || []).length ? <button type="button" className="gx-qchip" onClick={() => { const n = { ...on }; delete n[g.id]; onChange(n); }}>All</button> : null}
            {g.items.map((it) => {
              const pressed = (on[g.id] || []).includes(it.id), n = counts?.[g.id]?.[it.id] ?? 0;
              return (
                <button key={it.id} type="button" className={`gx-qchip ${pressed ? "on" : ""} ${it.tone || ""} ${!n && !pressed ? "zero" : ""}`} aria-pressed={pressed}
                  title={it.title || ""} onClick={() => onChange(toggle(on, g, it.id))}>
                  {it.label}<b>{n.toLocaleString()}</b>
                </button>);
            })}
          </div>
        </div>))}
    </div>);
}
