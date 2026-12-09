/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A theme colour, lightly: the canvas grid needs real colours, so the selection's tint is worked out from the theme's own.
/** "#1a73e8" -> "rgba(26, 115, 232, a)" (the theme's own blue, lightly); anything else as given. */
export function tint(color, a) {
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color || "");
  if (!h) return color;
  const x = h[1].length === 3 ? [...h[1]].map((c) => c + c).join("") : h[1];
  return `rgba(${parseInt(x.slice(0, 2), 16)}, ${parseInt(x.slice(2, 4), 16)}, ${parseInt(x.slice(4, 6), 16)}, ${a})`;
}
