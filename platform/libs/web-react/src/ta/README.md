# ta - technical analysis, pure JavaScript

No React, no DOM, no network: bars in, arrays out. The same code runs in the browser (PriceChart) and can run in a
Node service on the data servers (alerts, screeners, backtests over many instruments) - one set of formulas everywhere.

- `indicators.js` - 100+ indicators (`INDICATORS`: name, params, plots, `calc(bars, params)`), and the maths helpers
  (`sma`, `ema`, `rsi`, ...) as `TA`. From Wickline (MIT, see THIRD_PARTY_NOTICES.md); kept as in the original so its
  updates can be taken again - split it only together with an upstream update.
- `text.js` - their English names and labels.
