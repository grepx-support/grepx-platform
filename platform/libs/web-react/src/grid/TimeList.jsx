/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The times offered as you type (times.js), each with how it is said ("21:30  9:30 pm") - used by the grid's time cell
// and by the edit panel. No grid engine here, so it loads with the page.
import { useMemo } from "react";
import { spoken, suggest } from "./times.js";

export function TimeList({ q, around, at, onPick, onHover }) {
  const shown = useMemo(() => suggest(q, around), [q, around]);
  return (
    <ul role="listbox" className="gx-times">{shown.map((t, i) => (
      <li key={t} role="option" aria-selected={i === at} className={i === at ? "on" : ""} onMouseDown={(e) => { e.preventDefault(); onPick(t); }} onMouseEnter={() => onHover(i)}>
        <b>{t}</b><small>{spoken(t)}</small></li>))}</ul>);
}

