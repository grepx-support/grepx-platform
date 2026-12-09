# Third-party notices

Code taken into GrepX from open-source projects, with their licences. Libraries installed from npm / PyPI keep their own
licence files in the package; this file lists code copied into our source tree and engines we ship in our bundles.

## Wickline - MIT License
Copied (each file says so at its top: "From Wickline"): `platform/libs/web-react/src/ta/` (indicators, backtest),
`src/script/` (runner, worker, checks, ready-made scripts), `src/draw/` (drawing tools), `src/i18n/en.js` (their English
text), parts of `src/draw/util.js`. Source: https://github.com/grepx-support/wickline

    MIT License

    Copyright (c) 2026 Wickline contributors

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.

## Bundled engines (installed from npm by the product that uses them)
- **lightweight-charts** (TradingView) - Apache-2.0 - the PriceChart's chart engine. The chart shows TradingView's
  attribution logo as the library asks.
- **Univer** (`@univerjs/*`, DreamNum) - Apache-2.0 - the Sheet's spreadsheet engine.

## DataGrid engine (platform/libs/web-react/src/grid/engine.jsx) - MIT License
Shipped in the products' bundles (installed from npm, loaded when a grid opens): **Glide Data Grid** 6.0.4-alpha24
(`@glideapps/glide-data-grid`, (c) Glide), **fast-formula-parser** 1.0.19 ((c) LesterLyu), **@formulajs/formulajs** 4.6.1
((c) Formula.js contributors), and Glide's peers **lodash** 4.18 ((c) OpenJS Foundation), **marked** 16 ((c) MarkedJS),
**react-responsive-carousel** 3.2 ((c) Leandro Augusto Lemes). All MIT (text as above, with each project's copyright).
Checked 2026-12-02. 6.0.4-alpha24 is the Glide release that declares React 19 (the stable 6.0.3 stops at 18); rendered,
edited and saved in a real browser 2026-12-02. No legacy-peer-deps (it would stop npm installing peers such as vite).
