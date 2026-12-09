/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A strategy's backtest (ta/backtest.js) under the chart: the figures that matter first, its equity against buying and
// holding, and every trade. Money in the strategy's own units (its starting capital).
import { useMemo } from "react";

const n2 = (v, d = 2) => (v === null || v === undefined || !Number.isFinite(v) ? "-" : v.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d }));
const pct = (v) => (v === null || v === undefined || !Number.isFinite(v) ? "-" : `${v >= 0 ? "+" : ""}${n2(v)}%`);

/** Two lines (equity, buy and hold) as an SVG path pair over the same scale. */
export function equityPaths(equity, hold, w = 600, h = 120) {
  const all = [...equity, ...hold].filter(Number.isFinite);
  if (all.length < 2) return ["", ""];
  const lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1, n = equity.length;
  const path = (a) => Array.from(a, (v, i) => `${i ? "L" : "M"}${((i / (n - 1)) * w).toFixed(1)},${(h - ((v - lo) / span) * h).toFixed(1)}`).join("");
  return [path(equity), path(hold)];
}

export function StrategyReport({ name, report, dateOf = (i) => String(i) }) {
  const s = report.summary;
  const [eq, hold] = useMemo(() => equityPaths(report.equity, report.buyHold), [report]);
  const figures = [["Net profit", `${n2(s.netProfit)} (${pct(s.netProfitPct)})`], ["Buy and hold", pct(s.buyHoldPct)], ["Trades", s.trades],
    ["Win rate", s.winRate === null ? "-" : `${n2(s.winRate, 1)}%`], ["Profit factor", n2(s.profitFactor)], ["Max drawdown", `-${n2(s.maxDrawdownPct)}%`],
    ["Sharpe", n2(s.sharpe)], ["Sortino", n2(s.sortino)], ["Avg trade", pct(s.avgTradePct)], ["In the market", `${n2(s.exposurePct, 0)}%`]];
  return (
    <section className="sm-strat" aria-label={`Backtest of ${name}`}>
      <h3>Backtest · {name}</h3>
      <div className="sm-strat-figs">{figures.map(([k, v]) => <div key={k}><small className="muted">{k}</small><b>{v}</b></div>)}</div>
      <svg className="sm-strat-eq" viewBox="0 0 600 120" preserveAspectRatio="none" role="img" aria-label="Equity against buy and hold">
        <path d={hold} className="hold" /><path d={eq} className="eq" /></svg>
      <p className="small muted">Equity (blue) against buying and holding (grey). Orders fill at the next bar's open; costs as the script sets them.</p>
      <div className="sm-strat-trades"><table><thead><tr><th>#</th><th>Side</th><th>Entry</th><th>Exit</th><th>Price in</th><th>Price out</th><th>Result</th><th>Why out</th></tr></thead>
        <tbody>{report.trades.map((t, i) => (
          <tr key={i} className={t.pnl > 0 ? "up" : "down"}><td>{i + 1}</td><td>{t.side}</td><td>{dateOf(t.entryIndex)}</td><td>{dateOf(t.exitIndex)}</td>
            <td>{n2(t.entryPrice)}</td><td>{n2(t.exitPrice)}</td><td>{n2(t.pnl)} ({pct(t.pnlPct)})</td><td>{t.reason || ""}</td></tr>))}</tbody></table>
        {report.trades.length ? null : <p className="muted">No trades in this period.</p>}</div>
    </section>
  );
}
