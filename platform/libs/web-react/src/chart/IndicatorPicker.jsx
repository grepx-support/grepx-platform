/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The list to add an indicator from: search over 100+ by name or category, grouped by category.
import { useState } from "react";
import { INDICATORS } from "../ta/indicators.js";
import { catalogue } from "./plots.js";

export function IndicatorPicker({ onPick, onClose }) {
  const [q, setQ] = useState("");
  const list = catalogue(q);
  const groups = [...new Set(list.map((x) => x.category))];
  return (
    <div className="sm-chart-pick" role="dialog" aria-label="Add an indicator">
      <input autoFocus placeholder={`Search ${Object.keys(INDICATORS).length} indicators`} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Escape" && onClose()} />
      <div className="sm-chart-list">{groups.map((g) => (
        <section key={g}><h4>{g}</h4>{list.filter((x) => x.category === g).map((x) => (
          <button key={x.type} type="button" title={x.description} onClick={() => onPick(x.type)}><b>{x.short}</b> {x.name}</button>))}</section>))}
        {list.length ? null : <p className="muted">Nothing matches.</p>}
      </div>
    </div>
  );
}
