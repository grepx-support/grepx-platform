# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""A whole workbook from a product's records (openpyxl): a "Read me" sheet first (what it is, when, how to bring changes
back), then one sheet per kind of record - headings on row 1 (frozen, filterable), list columns as drop-downs (their
choices on a hidden "Lists" sheet), the record's ID and its change stamp in hidden columns, and a Delete? column.
Read-only sheets (money documents) are protected. Pure: the caller fetches the rows."""
from __future__ import annotations

import io

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter, quote_sheetname
from openpyxl.worksheet.datavalidation import DataValidation

from .cells import to_cell
from .spec import Sheet

ID, STAMP, DELETE = "ID", "Changed at (do not edit)", "Delete?"
HEAD = PatternFill("solid", fgColor="E8EEF7")
LOCKED = PatternFill("solid", fgColor="F1F3F4")
MAX_LIST = 2000


def headings(sheet: Sheet) -> list[str]:
    return [ID, STAMP, *(c.heading for c in sheet.columns), *([] if sheet.read_only or not sheet.delete else [DELETE])]


def build(product: str, books: list[tuple[Sheet, list[dict]]], exported_at: str, by: str, since: str = "") -> bytes:
    """since: this file holds only the rows changed after that time (an incremental export), said on the Read me sheet."""
    wb = Workbook()
    _read_me(wb.active, product, books, exported_at, by, since)
    lists = wb.create_sheet("Lists")
    lists.sheet_state = "hidden"
    at = 1
    for sheet, rows in books:
        at = _sheet(wb.create_sheet(sheet.name[:31]), sheet, rows, lists, at)
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def _read_me(ws, product: str, books, exported_at: str, by: str, since: str = "") -> None:
    ws.title = "Read me"
    lines = [
        (f"{product} - {'changes since ' + since if since else 'all your data'}", Font(bold=True, size=14)),
        (f"Exported {exported_at} by {by}." + (" Only rows changed since the previous export are here; export everything for a full copy." if since else ""), None),
        ("", None),
        ("Use it offline: sort, filter, add your own notes beside the columns.", None),
        ("To bring changes back: edit cells, add rows at the bottom of a sheet (leave ID empty), or put Yes in Delete?,", None),
        ("then upload this file in the app (Business > Workbook). You see every change before it is used, and nothing", None),
        ("changes until an admin approves. A row missing from the file is never deleted.", None),
        ("Do not edit the ID and Changed at columns. A row changed in the app after this export is flagged, not overwritten.", None),
        ("", None),
        ("Sheets", Font(bold=True)),
    ]
    for sheet, rows in books:
        lines.append((f"{sheet.name}: {len(rows)} rows{' - read only' if sheet.read_only else ''}{' - ' + sheet.help if sheet.help else ''}", None))
    for i, (text, font) in enumerate(lines, start=1):
        cell = ws.cell(row=i, column=1, value=text)
        if font:
            cell.font = font
    ws.column_dimensions["A"].width = 120


def _sheet(ws, sheet: Sheet, rows: list[dict], lists, at: int) -> int:
    heads = headings(sheet)
    ws.append(heads)
    for cell in ws[1]:
        cell.font, cell.fill = Font(bold=True), HEAD
    for r in rows:
        ws.append([str(r.get(sheet.key) or ""), str(r.get(sheet.stamp) or ""), *(to_cell(c, r.get(c.field)) for c in sheet.columns),
                   *([] if len(heads) == len(sheet.columns) + 2 else [None])])
    ws.freeze_panes = "C2"
    ws.auto_filter.ref = f"A1:{get_column_letter(len(heads))}{max(1, len(rows) + 1)}"
    ws.column_dimensions["A"].hidden = ws.column_dimensions["B"].hidden = True
    last = max(len(rows) + 500, 1000)                                 # room to add rows with the same drop-downs
    for j, col in enumerate(sheet.columns, start=3):
        letter = get_column_letter(j)
        ws.column_dimensions[letter].width = col.width
        if col.kind == "money":
            for (cell,) in ws.iter_rows(min_row=2, max_row=len(rows) + 1, min_col=j, max_col=j):
                cell.number_format = "#,##0.00"
        elif col.kind == "date":
            for (cell,) in ws.iter_rows(min_row=2, max_row=len(rows) + 1, min_col=j, max_col=j):
                cell.number_format = "yyyy-mm-dd"
        if col.kind == "list" and col.choices and not sheet.read_only:
            labels = [label for _, label in col.choices][:MAX_LIST]
            for i, label in enumerate(labels, start=1):
                lists.cell(row=i, column=at, value=label)
            ref = f"{quote_sheetname('Lists')}!${get_column_letter(at)}$1:${get_column_letter(at)}${len(labels)}"
            dv = DataValidation(type="list", formula1=ref, allow_blank=True)
            ws.add_data_validation(dv)
            dv.add(f"{letter}2:{letter}{last}")
            at += 1
        elif col.kind == "yesno" and not sheet.read_only:
            dv = DataValidation(type="list", formula1='"Yes,No"', allow_blank=True)
            ws.add_data_validation(dv)
            dv.add(f"{letter}2:{letter}{last}")
        if not col.editable or sheet.read_only:
            ws[f"{letter}1"].fill = LOCKED
    if heads[-1] == DELETE:
        letter = get_column_letter(len(heads))
        dv = DataValidation(type="list", formula1='"Yes"', allow_blank=True)
        ws.add_data_validation(dv)
        dv.add(f"{letter}2:{letter}{last}")
    if sheet.read_only:
        ws.protection.sheet = True                                    # money documents: look, sort, copy - not edit
        ws.protection.autoFilter = ws.protection.sort = False
    return at
