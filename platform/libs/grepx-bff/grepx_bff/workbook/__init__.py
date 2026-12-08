# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""The workbook: every record of a product as one Excel file to use offline, and changes made in it brought back -
compared, approved by an admin, then applied through the product's own checks. A product declares its Book (spec.py)
and mounts build(book); export.py / parse.py / diff.py / apply.py are pure and shared."""
from .spec import Book, Column, Sheet
from .router import build, snapshot

__all__ = ["Book", "Column", "Sheet", "build", "snapshot"]
