/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A small panel placed under a point on the screen (a column heading, a button), closed by Escape or a click outside.
import { useEffect, useRef } from "react";

export function Popover({ at, onClose, label, children, width = 300 }) {
  const box = useRef(null);
  useEffect(() => {
    const out = (e) => { if (box.current && !box.current.contains(e.target)) onClose(); };
    const esc = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", out); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", out); document.removeEventListener("keydown", esc); };
  }, [onClose]);
  const left = Math.max(8, Math.min(at.x, (globalThis.innerWidth || 1200) - width - 8));
  return <div ref={box} className="gx-pop" role="dialog" aria-label={label} style={{ left, top: at.y, width }}>{children}</div>;
}
