# GrepX analytics service

Checks the chart alerts every sea keeps (`/chart-alerts`: price or an indicator against a level, or a script's signal on
the last bar) with **the same code the browser charts use** (`libs/web-react/src/ta`, `alerts`, `script`). Its own
process on the processing servers - add more of them as alerts grow (split the seas between them with `SEAS`). It
reports each check to the sea (`POST /chart-alerts/{id}/check`); the sea turns false -> true into an event (the
Alerts feed in Studio, the alert's webhook).

    SEAS="https://sea.internal:8800" SEA_TOKENS="<token>" CHECK_EVERY_MIN=15 npm start      # or: npm run once
    npm test

Scripts from users run in a worker thread with the network, the process, timers and module loading removed, a memory
cap and a 5 s limit; code that names `import(`, `require(`, `process` or `globalThis` is refused. `npm start` runs Node
with its permission model (no file writes, no child processes). Give the service its own OS user and let it reach only
the seas (egress firewall). No npm dependencies.

systemd: `ExecStart=/usr/bin/npm start` in this folder, `Environment=SEAS=... SEA_TOKENS=...` from an EnvironmentFile
readable only by the service's user.

## Strategy scans (P7) and running it on a server

With `ANALYTICS_PORT` set the service also answers `POST /scan` (`Authorization: Bearer $ANALYTICS_TOKEN`):
`{code, inputs, bars: {instrument: [ohlcv…]}}` → `{rows, failed}` - one chart strategy over many instruments, each in
its own locked-down worker, ranked by net profit. Studio's BFF sends the bars (it holds the tenants' sea keys; this
service holds none) - `/quant/scan`, the Portfolios → Strategies tab.

    platform/services/analytics/run.sh deploy     # Node 22+; makes ANALYTICS_TOKEN, tests, (re)starts on 127.0.0.1:3073
    platform/services/analytics/run.sh token      # ANALYTICS_URL / ANALYTICS_TOKEN for Studio's .env

Ocean Studio's `deploy.sh` runs this and fills its `.env` (skip with `ANALYTICS=0`; a URL already set is kept, so a
service on another server can be used instead).
