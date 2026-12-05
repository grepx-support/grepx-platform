/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Time zone and currency as lists, never typed: every IANA zone and ISO currency the browser knows (Intl), the value
// already set (or this browser's own zone) chosen. Every product's business forms use them.
//   <TimezoneField name="timezone" value={b.timezone} />   <CurrencyField name="currency" value={b.currency} />
import { useMemo } from "react";

const listed = (kind, fallback) => { try { return Intl.supportedValuesOf(kind); } catch { return fallback; } };
// Chrome still lists some zones by their old names (Asia/Calcutta); show and save the current IANA name.
const RENAMED = { "Asia/Calcutta": "Asia/Kolkata", "Asia/Saigon": "Asia/Ho_Chi_Minh", "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon", "Europe/Kiev": "Europe/Kyiv", "America/Godthab": "America/Nuuk", "Atlantic/Faeroe": "Atlantic/Faroe" };
const modern = (z) => RENAMED[z] || z;
const ZONES = ["UTC", "Asia/Kolkata", "Asia/Singapore", "Asia/Dubai", "Europe/London", "America/New_York"];
const CURRENCIES = ["INR", "SGD", "USD", "EUR", "GBP", "AED"];
export const browserZone = () => { try { return modern(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"); } catch { return "UTC"; } };

/** Every time zone, "Asia/Kolkata (UTC+05:30)" - the current one first if it is not in the list (so nothing is lost). */
export function zoneOptions(current = "") {
  const all = [...new Set(listed("timeZone", ZONES).map(modern))].sort();
  const offset = (z) => { try { return new Intl.DateTimeFormat("en", { timeZone: z, timeZoneName: "longOffset" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value.replace("GMT", "UTC") || ""; } catch { return ""; } };
  return [...(current && !all.includes(current) ? [current] : []), ...all].map((z) => ({ value: z, label: `${z.replace(/_/g, " ")}${offset(z) ? ` (${offset(z) === "UTC" ? "UTC+00:00" : offset(z)})` : ""}` }));
}

/** Every currency, "INR - Indian Rupee". */
export function currencyOptions(current = "") {
  const all = listed("currency", CURRENCIES);
  let names = null; try { names = new Intl.DisplayNames(["en"], { type: "currency" }); } catch { /* codes only */ }
  return [...(current && !all.includes(current) ? [current] : []), ...all].map((c) => ({ value: c, label: names ? `${c} - ${names.of(c)}` : c }));
}

export function TimezoneField({ name = "timezone", value, label = "Time zone" }) {
  const opts = useMemo(() => zoneOptions(value), [value]);
  return <label>{label}<select name={name} defaultValue={value || browserZone()} required>{opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;
}

export function CurrencyField({ name = "currency", value, label = "Currency" }) {
  const opts = useMemo(() => currencyOptions(value), [value]);
  return <label>{label}<select name={name} defaultValue={value || "INR"} required>{opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;
}
