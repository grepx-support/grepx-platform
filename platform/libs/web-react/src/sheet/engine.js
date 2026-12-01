/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// The spreadsheet engine behind every Sheet: Univer (Apache-2.0) - formulas, filter, sort, fill, copy / paste with
// Excel, find and replace, conditional formats, data validation lists, freeze, undo. The only file that knows it, loaded
// only when a sheet opens (its own chunk). Products install the @univerjs presets and build .css as text.
//   const book = openBook(element, workbookData, { lists, dark })  ->  the port SheetSync uses + .on(changed, calculated), .dispose()
import { createUniver, LocaleType, mergeLocales } from "@univerjs/presets";
import { UniverSheetsCorePreset } from "@univerjs/preset-sheets-core";
import core from "@univerjs/preset-sheets-core/locales/en-US";
import { UniverSheetsFilterPreset } from "@univerjs/preset-sheets-filter";
import filter from "@univerjs/preset-sheets-filter/locales/en-US";
import { UniverSheetsSortPreset } from "@univerjs/preset-sheets-sort";
import sort from "@univerjs/preset-sheets-sort/locales/en-US";
import { UniverSheetsDataValidationPreset } from "@univerjs/preset-sheets-data-validation";
import validation from "@univerjs/preset-sheets-data-validation/locales/en-US";
import { UniverSheetsFindReplacePreset } from "@univerjs/preset-sheets-find-replace";
import find from "@univerjs/preset-sheets-find-replace/locales/en-US";
import { UniverSheetsConditionalFormattingPreset } from "@univerjs/preset-sheets-conditional-formatting";
import formats from "@univerjs/preset-sheets-conditional-formatting/locales/en-US";
import coreCss from "@univerjs/preset-sheets-core/lib/index.css";
import filterCss from "@univerjs/preset-sheets-filter/lib/index.css";
import sortCss from "@univerjs/preset-sheets-sort/lib/index.css";
import validationCss from "@univerjs/preset-sheets-data-validation/lib/index.css";
import findCss from "@univerjs/preset-sheets-find-replace/lib/index.css";
import formatsCss from "@univerjs/preset-sheets-conditional-formatting/lib/index.css";
import { OWN_COLS } from "./book.js";

function styles() {
  if (document.getElementById("grepx-sheet-engine-css")) return;
  const tag = Object.assign(document.createElement("style"), { id: "grepx-sheet-engine-css" });
  tag.textContent = [coreCss, filterCss, sortCss, validationCss, findCss, formatsCss].join("\n");
  document.head.append(tag);
}

/** Open a workbook in `element`. `lists`: {column index: [labels]} shown as dropdowns from row `first` down. */
export function openBook(element, data, { lists = {}, first = 1, dark = false } = {}) {
  styles();
  const { univer, univerAPI: api } = createUniver({
    locale: LocaleType.EN_US, darkMode: dark,
    locales: { [LocaleType.EN_US]: mergeLocales(core, filter, sort, validation, find, formats) },
    presets: [UniverSheetsCorePreset({ container: element, header: true, toolbar: true, footer: false, disableTextFormatMark: true, disableTextFormatAlert: true }), UniverSheetsFilterPreset(), UniverSheetsSortPreset(),
      UniverSheetsDataValidationPreset(), UniverSheetsFindReplacePreset(), UniverSheetsConditionalFormattingPreset()],
  });
  const book = api.createWorkbook(data), sheet = book.getActiveSheet(), unitId = book.getId(), subUnitId = sheet.getSheetId();
  const rows = sheet.getMaxRows() - first;
  for (const [c, labels] of Object.entries(lists)) {
    if (!labels.length) continue;
    const rule = api.newDataValidation().requireValueInList(labels.map(String), false, true).setAllowInvalid(true).build();
    sheet.getRange(first, Number(c), rows, 1).setDataValidation(rule);
  }
  let quiet = 0;
  const port = {
    ownCols: OWN_COLS,
    api,                                                                        // Univer's own API, for a page that needs more
    read: (r, c) => sheet.getRange(r, c).getValue(),
    formula: (r, c) => sheet.getRange(r, c).getFormula() || "",
    /** Set a cell without it counting as the user's edit or entering undo (the service's value, a mark). */
    write(r, c, cell) {
      quiet++;
      try { api.syncExecuteCommand("sheet.mutation.set-range-values", { unitId, subUnitId, cellValue: { [r]: { [c]: cell } }, isOverrideStyle: "s" in cell }); }
      finally { quiet--; }
    },
    go: (r, c) => sheet.getRange(r, c).activate(),
    on(changed, calculated) {
      const a = api.addEvent(api.Event.CommandExecuted, (e) => { if (!quiet && e.params?.unitId === unitId) changed(e.id, e.params); });
      const b = api.getFormula().calculationEnd(() => calculated());
      return () => { a.dispose(); b.dispose(); };
    },
    dispose: () => univer.dispose(),
  };
  return port;
}
