/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The grid's right-click menu, like Excel's: Copy, Cut, Paste, Edit, Add a row, Duplicate, Clear - each with its key, a
// greyed item when it cannot be done here. Arrow keys move, Enter picks, Escape closes.
import { useEffect, useRef } from "react";

export function ContextMenu({ at, items, onClose }) {
  const box = useRef(null);
  useEffect(() => {
    const out = (e) => { if (box.current && !box.current.contains(e.target)) onClose(); };
    document.addEventListener("mousedown", out);
    box.current?.querySelector("button:not([disabled])")?.focus();
    return () => document.removeEventListener("mousedown", out);
  }, [onClose]);
  const keys = (e) => {
    const all = [...box.current.querySelectorAll("button:not([disabled])")], i = all.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); onClose(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); all[(i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus(); }
  };
  const left = Math.max(8, Math.min(at.x, (globalThis.innerWidth || 1200) - 248)), top = Math.max(8, Math.min(at.y, (globalThis.innerHeight || 800) - 40 * items.length - 16));
  return (
    <div ref={box} className="gx-menu" role="menu" aria-label="Cells" style={{ left, top }} onKeyDown={keys}>
      {items.map((it, i) => (it.line ? <hr key={`l${i}`} /> : (
        <button key={it.label} type="button" role="menuitem" disabled={!!it.off} title={it.off || ""} onClick={() => { onClose(); it.run(); }}>
          <span>{it.label}</span>{it.keys ? <kbd>{it.keys}</kbd> : null}
        </button>)))}
    </div>);
}
