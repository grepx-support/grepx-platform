/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The user's paper account, kept in their browser (one account for every chart, like a real one).
import { PaperAccount } from "./account.js";

const KEY = "grepx.paper.account";
export function loadAccount(store = globalThis.localStorage) {
  try { return new PaperAccount({}, JSON.parse(store?.getItem(KEY) || "null")); } catch { return new PaperAccount(); }
}
export function saveAccount(account, store = globalThis.localStorage) {
  try { store?.setItem(KEY, JSON.stringify(account.toJSON())); } catch { /* full or blocked */ }
}
/** The account's fills on one instrument as chart markers. */
export const fillMarkers = (account, symbol) => account.fills.filter((f) => f.symbol === symbol && f.time != null).map((f) => ({
  time: f.time, position: f.side === "buy" ? "belowBar" : "aboveBar", shape: f.side === "buy" ? "arrowUp" : "arrowDown",
  color: f.side === "buy" ? "#2563eb" : "#d97706", text: `${f.side === "buy" ? "B" : "S"} ${f.qty}` }));
