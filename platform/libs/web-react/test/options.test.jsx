/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Option chains: Black-Scholes both ways (price from IV, IV from price), max pain, and the chain on screen.
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { blackScholes, impliedVol, maxPain } from "../src/ta/options.js";
import { OptionChain } from "../src/options/OptionChain.jsx";

const NOW = Date.UTC(2026, 11, 1);
const AT = NOW / 1000 + 30 * 86400;
const leg = (bid, ask, iv, oi) => ({ bid, ask, mark: (bid + ask) / 2, ivQuoted: iv, oi, volume: 1 });
const CHAIN = { source: "deribit", symbol: "BTC", delayed: false, multiplier: 1, unit: "BTC", underlying: { price: 100, forward: 100, currency: "USD" },
  expiries: [{ t: AT, at: AT }, { t: AT + 86400 * 30, at: AT + 86400 * 30 }], expiry: AT, expiresAt: AT,
  rows: [90, 100, 110].map((k) => ({ strike: k, call: leg(Math.max(1, 100 - k) + 2, Math.max(1, 100 - k) + 3, 0.5, 10), put: leg(Math.max(1, k - 100) + 2, Math.max(1, k - 100) + 3, 0.5, 20) }))};

describe("option maths", () => {
  it("a price from an IV gives that IV back", () => {
    const p = blackScholes({ type: "C", S: 100, K: 105, T: 0.25, r: 0, iv: 0.4 });
    expect(p.delta).toBeGreaterThan(0.3);
    expect(impliedVol({ type: "C", S: 100, K: 105, T: 0.25, r: 0, price: p.price })).toBeCloseTo(0.4, 3);
  });
  it("max pain is the strike where holders lose most", () => {
    expect(maxPain(CHAIN.rows.map((r) => ({ ...r, call: { oi: 10 }, put: { oi: 10 } })))).toBe(100);
  });
  it("shows the chain and its figures; expiries can be picked", () => {
    const onExpiry = vi.fn();
    render(<OptionChain chain={CHAIN} onExpiry={onExpiry} now={NOW} />);
    expect(screen.getByText(/ATM IV/)).toBeTruthy();
    expect(screen.getByText("110")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Expiry"), { target: { value: String(AT + 86400 * 30) } });
    expect(onExpiry).toHaveBeenCalledWith(AT + 86400 * 30);
  });
});
