/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// What the drawing tools need from the page: a little per-user storage and number formatting (from Wickline's util.js,
// MIT - see THIRD_PARTY_NOTICES.md).
import { locale } from "../i18n/index.js";

export const store = {
  get(key, fallback) { try { const v = localStorage.getItem(`grepx.chart.${key}`); return v == null ? fallback : JSON.parse(v); } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(`grepx.chart.${key}`, JSON.stringify(value)); } catch { /* full or blocked */ } },
};

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

const formats = new Map();
export function numberFormat(min, max) {
  const key = `${min}|${max}`;
  if (!formats.has(key)) formats.set(key, new Intl.NumberFormat(locale, { minimumFractionDigits: min, maximumFractionDigits: max }));
  return formats.get(key);
}
export const formatNumber = (v, d) => (v == null || !Number.isFinite(v) ? "-" : numberFormat(d, d).format(v));
export const fixed = (v, d) => v.toFixed(d);
