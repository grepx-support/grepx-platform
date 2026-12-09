/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A market map for every product: tiles sized by one number (market cap, volume) and coloured by a change (red - grey -
// green, strongest at ±max %), grouped (sector, category). Fills its width; a tile is a link.
//   <Heatmap rows={[{id, label, size, change, group, href}]} max={5} height={560} />
import { useEffect, useRef, useState } from "react";
import { heatColor } from "./treemap.js";
import { groups, layout } from "./layout.js";

const pct = (v) => (v == null || !Number.isFinite(v) ? "-" : `${v > 0 ? "+" : ""}${v.toFixed(2)}%`);

export function Heatmap({ rows, max = 5, height = 560, top = 300 }) {
  const box = useRef(null);
  const [w, setW] = useState(900);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { tiles, labels } = layout(groups(rows, { top }), w, height);
  return (
    <div ref={box} className="sm-heat" style={{ height }} role="img" aria-label={`Market map of ${tiles.length}`}>
      {labels.map((l) => <span key={l.name} className="sm-heat-group" style={{ left: l.x, top: l.y, width: l.w }}>{l.name}</span>)}
      {tiles.map(({ r, x, y, w: tw, h: th }) => (
        <a key={r.id} href={r.href} className="sm-heat-tile" title={`${r.label} ${pct(r.change)}`}
          style={{ left: x, top: y, width: tw, height: th, background: heatColor(r.change, max) }}>
          {tw > 34 && th > 22 ? <><b>{r.label}</b>{th > 36 ? <small>{pct(r.change)}</small> : null}</> : null}</a>))}
    </div>
  );
}
