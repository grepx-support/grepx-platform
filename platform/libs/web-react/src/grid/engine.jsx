/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The grid engine behind every DataGrid: Glide Data Grid (MIT) - canvas, so 100,000s of rows scroll smoothly; range
// selection, copy / paste with Excel, fill handle, resize / move / freeze columns, list cells. The only file (with
// selectCell.jsx) that knows it; loaded with the formula parser (fast-formula-parser + formula.js, MIT) as one chunk when a
// grid opens. Products install @glideapps/glide-data-grid (+ lodash, marked, react-responsive-carousel), fast-formula-parser
// and @formulajs/formulajs,
// and build .css as text.
import { useEffect, useMemo, useRef, useState } from "react";
import { CompactSelection, DataEditor, GridCellKind } from "@glideapps/glide-data-grid";
import css from "@glideapps/glide-data-grid/dist/index.css";
import Parser from "fast-formula-parser";
import * as formulajs from "@formulajs/formulajs";
import { display } from "./cells.js";
import { tint } from "./tint.js";
import { withAllFunctions } from "./functions.js";
import { selectCell, selectRenderer } from "./selectCell.jsx";

export const FormulaParser = withAllFunctions(Parser, formulajs);

function once() {
  if (!document.getElementById("grepx-grid-css")) document.head.append(Object.assign(document.createElement("style"), { id: "grepx-grid-css", textContent: css }));
  if (!document.getElementById("portal")) {
    const d = Object.assign(document.createElement("div"), { id: "portal" });
    Object.assign(d.style, { position: "fixed", left: "0", top: "0", zIndex: "9999" });
    document.body.append(d);
  }
}

const COLOR = /^(#[0-9a-f]{3,8}|rgba?\([^)]*\))$/i;
/** The page's own colours and font, so the grid looks like the app (not a spreadsheet program). */
function themeOf(el) {
  const cs = getComputedStyle(el);
  const v = (name, fallback) => { const x = cs.getPropertyValue(name).trim(); return COLOR.test(x) ? x : fallback; };
  const ink = v("--ink", "#1f2937"), muted = v("--muted", "#6b7280"), card = v("--card", "#ffffff"), soft = v("--card-2", v("--bg", "#f8fafc"));
  const primary = v("--primary", "#2563eb");
  return {
    accentColor: primary, accentLight: tint(primary, 0.1), accentFg: v("--primary-ink", "#ffffff"),
    textDark: ink, textMedium: muted, textLight: muted, textHeader: muted, textBubble: ink, textHeaderSelected: v("--primary-ink", "#ffffff"),
    bgCell: card, bgCellMedium: soft, bgHeader: soft, bgHeaderHasFocus: v("--bg-2", "#eef2ff"), bgHeaderHovered: v("--bg-2", "#f1f5f9"),
    bgBubble: soft, bgBubbleSelected: card, bgSearchResult: "rgba(234, 179, 8, 0.18)", bgIconHeader: muted, fgIconHeader: card,
    borderColor: v("--line", "#e5e7eb"), horizontalBorderColor: v("--line", "#e5e7eb"), drilldownBorder: "rgba(0,0,0,0)", linkColor: v("--primary", "#2563eb"),
    fontFamily: cs.fontFamily || "system-ui, sans-serif", baseFontStyle: "13px", headerFontStyle: "600 12.5px", editorFontSize: "13px",
    cellHorizontalPadding: 10, cellVerticalPadding: 4, lineHeight: 1.4,
  };
}

const READ_ONLY = { bgCell: "rgba(100, 116, 139, 0.06)" };
const MARK = { bad: { bgCell: "rgba(220, 38, 38, 0.12)" }, needs: { bgCell: "rgba(234, 88, 12, 0.12)" }, saving: { bgCell: "rgba(234, 179, 8, 0.12)" } };   // light and dark alike
const RIGHT = new Set(["money", "number"]);

/** Our column + value + state -> the engine's cell. Every type but lists is text: typing, paste and fill go through cells.js. */
export function cellOf(col, value, { readOnly, mark } = {}) {
  const shown = display(col, value);
  const themeOverride = MARK[mark] || (readOnly ? READ_ONLY : undefined);
  if (col.type === "select" && !readOnly) return selectCell(value, shown, col.options || [], { themeOverride });
  return { kind: GridCellKind.Text, data: shown, displayData: shown, allowOverlay: !readOnly, readonly: !!readOnly,
    contentAlign: RIGHT.has(col.type) || (col.numeric && typeof value === "number") ? "right" : undefined, themeOverride };
}

/** Glide's selection -> plain lists: every block (Ctrl adds blocks), whole rows (row numbers), whole columns. */
export const picked = (s) => ({ ranges: [s.current?.range, ...(s.current?.rangeStack || [])].filter(Boolean), rows: s.rows?.toArray?.() || [], columns: s.columns?.toArray?.() || [] });

const rawOf = (cell) => (cell.kind === GridCellKind.Custom ? cell.data.value : cell.data);

/** Props: columns (shown), count, cellAt(c, r), onEdits([{col, row, raw}]), onAppend?, onHeaderMenu(c, bounds), onResize(key, w),
 * onPasteBlock([c, r], lines), onMoved(from, to), freeze, onRange(range | null), onSelect?({ranges, rows, columns}) - every block,
 * whole row and whole column selected (for Edit selection), api (ref: {go(c, r)}), readOnly. */
export function GridView({ columns, count, cellAt, onEdits, onPasteBlock, onAppend, onHeaderMenu, onResize, onMoved, freeze = 1, onRange, onSelect, api, readOnly }) {
  const box = useRef(null), grid = useRef(null);
  const [theme, setTheme] = useState(null);
  const [sel, setSel] = useState({ columns: CompactSelection.empty(), rows: CompactSelection.empty() });
  useEffect(() => { once(); setTheme(themeOf(box.current)); }, []);
  useEffect(() => {
    if (api) api.current = { go: (c, r) => { grid.current?.scrollTo(c, r, "both", 0, 0, { vAlign: "center" }); setSel({ current: { cell: [c, r], range: { x: c, y: r, width: 1, height: 1 }, rangeStack: [] }, columns: CompactSelection.empty(), rows: CompactSelection.empty() }); } };
  }, [api]);
  const gridColumns = useMemo(() => columns.map((c) => ({ title: c.head, id: c.key, width: c.width || 120, hasMenu: true,
    icon: c.own ? (c.formula ? "headerMath" : "headerString") : undefined,
    themeOverride: undefined })), [columns]);
  return (
    <div ref={box} className="gx-grid-engine">
      {theme ? (
        <DataEditor ref={grid} theme={theme} columns={gridColumns} rows={count} getCellContent={([c, r]) => cellAt(c, r)}
          onCellsEdited={readOnly ? undefined : (items) => { onEdits(items.map(({ location: [c, r], value }) => ({ col: c, row: r, raw: rawOf(value) }))); return true; }}
          getCellsForSelection onPaste={readOnly ? false : (target, values) => { onPasteBlock(target, values); return false; }} fillHandle={!readOnly} rowMarkers="number" freezeColumns={Math.min(freeze, columns.length)}
          smoothScrollX smoothScrollY width="100%" height="100%" rowHeight={34} headerHeight={38} customRenderers={[selectRenderer]}
          onHeaderMenuClick={(c, bounds) => onHeaderMenu(c, bounds)} onColumnResize={(col, w) => onResize(col.id, Math.round(w))}
          onColumnMoved={(from, to) => onMoved(from, to)} gridSelection={sel}
          onGridSelectionChange={(s) => { setSel(s); onRange(s.current?.range || null); onSelect?.(picked(s)); }}
          trailingRowOptions={onAppend && !readOnly ? { hint: "Add a row", sticky: true, tint: true } : undefined}
          onRowAppended={onAppend && !readOnly ? () => { onAppend(); } : undefined} />
      ) : null}
    </div>
  );
}
