# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""An uploaded workbook read back: each sheet's cells as rows (values only, formulas as their results). Limits keep a
wrong file from tying the server up."""
from __future__ import annotations

import io
import zipfile

from openpyxl import load_workbook

MAX_BYTES = 25 * 1024 * 1024
MAX_ROWS = 50000


class WorkbookError(ValueError):
    pass


def read(data: bytes) -> dict[str, list[list]]:
    if not data:
        raise WorkbookError("The file is empty")
    if len(data) > MAX_BYTES:
        raise WorkbookError("The file is larger than 25 MB")
    try:
        wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    except (zipfile.BadZipFile, KeyError, OSError, ValueError) as exc:
        raise WorkbookError("This is not an Excel workbook (.xlsx) - export one from the app and edit that") from exc
    out = {}
    try:
        for ws in wb.worksheets:
            rows = []
            for i, row in enumerate(ws.iter_rows(values_only=True)):
                if i > MAX_ROWS:
                    raise WorkbookError(f'"{ws.title}" has more than {MAX_ROWS} rows')
                rows.append(list(row))
            out[ws.title] = rows
    finally:
        wb.close()
    return out
