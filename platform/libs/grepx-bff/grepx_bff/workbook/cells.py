# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Values between the records and the cells, pure: money in cents <-> 12.50, dates <-> Excel dates, lists by their
labels ("Tiger", not d-17), yes / no. from_cell returns (value, why-not) so a bad cell is reported, never guessed."""
from __future__ import annotations

import re
from datetime import date, datetime, time
from decimal import Decimal, InvalidOperation

from .spec import Column

YES = {"yes", "y", "true", "1", "x"}
NO = {"no", "n", "false", "0", ""}


def to_cell(col: Column, v):
    """A record's value as the workbook shows it."""
    if v is None or v == "":
        return None
    if col.kind == "money":
        return float(Decimal(int(v)) / 100) if str(v).lstrip("-").isdigit() else v
    if col.kind == "date":
        try:
            return date.fromisoformat(str(v)[:10])
        except ValueError:
            return str(v)
    if col.kind == "yesno":
        return "Yes" if v in (True, "true", "yes", 1) else "No"
    if col.kind == "list":
        return next((label for value, label in col.choices if str(value) == str(v)), str(v))
    if isinstance(v, (list, dict)):
        return ", ".join(str(x.get("place") or x.get("name") or x) if isinstance(x, dict) else str(x) for x in (v if isinstance(v, list) else [v]))
    return v


def from_cell(col: Column, raw):
    """A cell as the record keeps it -> (value, "" or why it cannot be taken)."""
    if raw is None or (isinstance(raw, str) and not raw.strip()):
        return ("" if col.kind not in ("yesno",) else False), ""
    text = raw.strip() if isinstance(raw, str) else raw
    if col.kind == "money":
        try:
            return int((Decimal(str(text).replace(",", "")) * 100).quantize(Decimal("1"))), ""
        except InvalidOperation:
            return None, f'"{raw}" is not an amount'
    if col.kind == "number":
        try:
            n = Decimal(str(text).replace(",", ""))
            return (int(n) if n == n.to_integral_value() else float(n)), ""
        except InvalidOperation:
            return None, f'"{raw}" is not a number'
    if col.kind == "date":
        if isinstance(text, datetime):
            return text.date().isoformat(), ""
        if isinstance(text, date):
            return text.isoformat(), ""
        m = re.fullmatch(r"(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})", str(text))
        try:
            return (date(int(m[3]), int(m[2]), int(m[1])) if m else date.fromisoformat(str(text)[:10])).isoformat(), ""
        except ValueError:
            return None, f'"{raw}" is not a date (use 2026-12-31 or 31/12/2026)'
    if col.kind == "time":
        if isinstance(text, (time, datetime)):
            return f"{text.hour:02d}:{text.minute:02d}", ""
        m = re.fullmatch(r"(\d{1,2})[:.]?(\d{2})", str(text))
        if not m or int(m[1]) > 23 or int(m[2]) > 59:
            return None, f'"{raw}" is not a time (use 09:30)'
        return f"{int(m[1]):02d}:{m[2]}", ""
    if col.kind == "yesno":
        t = str(text).lower()
        if t in YES:
            return True, ""
        if t in NO:
            return False, ""
        return None, f'"{raw}" is not Yes or No'
    if col.kind == "list":
        for value, label in col.choices:
            if str(text).lower() in (str(label).lower(), str(value).lower()):
                return value, ""
        return None, f'"{raw}" is not in the list'
    return str(text), ""


def same(col: Column, record_value):
    """A record's value as from_cell would give it - so the two sides compare like for like."""
    return from_cell(col, to_cell(col, record_value))[0]


def shown(col: Column, value) -> str:
    """A value as people read it in the preview."""
    v = to_cell(col, value)
    if v is None or v == "":
        return "–"
    if isinstance(v, date):
        return v.isoformat()
    if isinstance(v, float):
        return f"{v:,.2f}"
    return str(v)
