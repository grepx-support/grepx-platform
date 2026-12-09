/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Paper trading on the chart: buy and sell this instrument at the market, with a limit or a stop, with a stop loss and
// take profit - filled against replayed bars (or the latest price); positions, orders, results. Simulated only.
import { useState } from "react";
import { ORDER_TYPES } from "./account.js";

const n2 = (v) => (v == null || !Number.isFinite(v) ? "-" : v.toLocaleString(undefined, { maximumFractionDigits: 2 }));

export function PaperPanel({ account, symbol, price, time, onChange }) {
  const [o, setO] = useState({ type: "market", qty: 1, price: "", sl: "", tp: "" });
  const [msg, setMsg] = useState("");
  const act = (r) => { setMsg(r.ok === false ? r.error : ""); onChange(); };
  const order = (side) => act(account.placeOrder({ ...o, symbol, side }, { price, time }));
  const pos = account.positions[symbol];
  const s = account.stats();
  return (
    <section className="sm-paper" aria-label="Paper trading">
      <div className="row">
        <select aria-label="Order type" value={o.type} onChange={(e) => setO({ ...o, type: e.target.value })}>{Object.entries(ORDER_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <label>Qty<input type="number" min="0" value={o.qty} onChange={(e) => setO({ ...o, qty: e.target.value })} /></label>
        {o.type !== "market" ? <label>Price<input type="number" value={o.price} onChange={(e) => setO({ ...o, price: e.target.value })} /></label> : null}
        <label>Stop loss<input type="number" value={o.sl} onChange={(e) => setO({ ...o, sl: e.target.value })} /></label>
        <label>Take profit<input type="number" value={o.tp} onChange={(e) => setO({ ...o, tp: e.target.value })} /></label>
        <button type="button" className="btn small sm-buy" onClick={() => order("buy")}>Buy</button>
        <button type="button" className="btn small sm-sell" onClick={() => order("sell")}>Sell</button>
        {pos ? <button type="button" className="btn small" onClick={() => act(account.closePosition(symbol, { price, time }))}>Close position</button> : null}
        <button type="button" className="btn small" onClick={() => { account.reset(); onChange(); }}>Reset account</button>
        <span className="small sm-paper-err">{msg}</span>
      </div>
      <p className="small">Equity <b>{n2(account.equity)}</b> · cash {n2(account.cash)} · open P&amp;L {n2(account.openPnl)} · {s.trades} trades{s.winRate != null ? `, ${n2(s.winRate)}% won` : ""}
        {pos ? <> · <b>{pos.qty > 0 ? "Long" : "Short"} {Math.abs(pos.qty)}</b> at {n2(pos.avg)} ({n2(account.unrealized(symbol))})</> : null}
        {account.orders.filter((x) => x.symbol === symbol).map((x) => <span key={x.id}> · {x.side} {x.qty} {x.type} {n2(x.price)} <button type="button" className="btn small" onClick={() => act(account.cancelOrder(x.id))}>×</button></span>)}</p>
      <p className="small muted">Simulated - no real orders. Fills against each new bar: market now, limits and stops when the bar reaches them.</p>
    </section>
  );
}
