/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// One strategy (or indicator) over many instruments - the same script, the same backtest, any asset class: each run in
// its own locked-down worker (runner.js), a few at a time; ranked by the strategy's net profit % (indicators: by whether
// they signal on the last bar). One that fails is reported, never stops the rest.
import { toBars } from "../../../libs/web-react/src/chart/plots.js";

async function pool(items, size, fn) {
  const out = [];
  let next = 0;
  const lane = async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, lane));
  return out;
}

export function rowOf(instrument, res, bars) {
  const s = res.strategy?.summary;
  const last = bars.length - 1;
  const signal = res.markers.some((m) => m.i === last) || (res.strategy?.markers || []).some((m) => m.i === last);
  return { instrument, name: res.meta.name, signal_now: signal, bars: bars.length,
    ...(s ? { net_profit_pct: s.netProfitPct, trades: s.trades, win_rate: s.winRate, profit_factor: Number.isFinite(s.profitFactor) ? s.profitFactor : null,
      max_drawdown_pct: s.maxDrawdownPct, sharpe: s.sharpe, buy_hold_pct: s.buyHoldPct } : {}) };
}

/** {code, inputs, bars: {instrument: [{time, open, high, low, close, volume}]}} -> {rows ranked, failed}. */
export async function scan({ code, inputs = {}, bars }, { run, size = 4 } = {}) {
  const ids = Object.keys(bars || {}).slice(0, 500);
  const results = await pool(ids, size, async (id) => {
    const b = toBars(bars[id]);
    if (b.length < 30) return { instrument: id, error: "fewer than 30 bars" };
    try { return rowOf(id, await run({ code, bars: b, inputs }), b); } catch (err) { return { instrument: id, error: String(err.message || err).slice(0, 200) }; }
  });
  const ok = results.filter((r) => !r.error), failed = results.filter((r) => r.error);
  ok.sort((a, b) => (b.net_profit_pct ?? (b.signal_now ? 1 : 0)) - (a.net_profit_pct ?? (a.signal_now ? 1 : 0)));
  return { rows: ok, failed };
}
