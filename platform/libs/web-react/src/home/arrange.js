/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Home layout moves - pure: put one widget before another (drag and drop), or one step earlier / later (buttons).

export function before(order, id, target) {
  if (id === target || !order.includes(id) || !order.includes(target)) return order;
  const rest = order.filter((x) => x !== id);
  rest.splice(rest.indexOf(target), 0, id);
  return rest;
}

export function step(order, id, by) {
  const i = order.indexOf(id), j = i + by;
  if (i < 0 || j < 0 || j >= order.length) return order;
  const out = [...order];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export const SIZE_LABEL = { s: "Small", m: "Medium", l: "Wide" };
