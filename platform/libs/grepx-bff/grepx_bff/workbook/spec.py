# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""What a product's workbook holds: its sheets, each one kind of record. A product declares them once; export, import,
the comparison and applying the changes are shared (this package). No product words here.

    Book("fleetwise", (Sheet("Customers", "customer_id", (Column("Name", "name"), ...), rows=..., save=..., perms=("customers",)), ...))

rows(k) -> the records as dicts (money in cents, dates as YYYY-MM-DD); save(k, values, current) makes one (current None)
or changes one with the fields typed - through the product's own checks, so an import is held to the same rules as the
screens; delete(k, key). A sheet without save is read-only (money documents): exported, never imported."""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field, replace
from typing import Any, Callable, Optional

KINDS = ("text", "long", "number", "money", "date", "time", "yesno", "list")


@dataclass(frozen=True)
class Column:
    heading: str
    field: str
    kind: str = "text"
    editable: bool = True
    options: Optional[Callable[[Any], list[tuple[str, str]]]] = None    # k -> [(value, label)] for a "list" column
    width: int = 18
    choices: tuple[tuple[str, str], ...] = ()                           # options resolved for one export / import

    def resolved(self, k) -> "Column":
        return replace(self, choices=tuple(self.options(k))) if self.options else self


@dataclass(frozen=True)
class Sheet:
    name: str
    key: str
    columns: tuple[Column, ...]
    rows: Callable[[Any], list[dict]]
    save: Optional[Callable[[Any, dict, Optional[dict]], Any]] = None
    delete: Optional[Callable[[Any, str], Any]] = None
    perms: tuple[str, ...] = ()
    label: Optional[Callable[[dict], str]] = None   # how a row is named in the preview (default: its first column)
    help: str = ""

    @property
    def read_only(self) -> bool:
        return self.save is None

    def name_of(self, row: dict) -> str:
        if self.label:
            return self.label(row)
        first = self.columns[0].field if self.columns else self.key
        return str(row.get(first) or row.get(self.key) or "")

    def stamp_of(self, row: dict) -> str:
        """A fingerprint of the row's columns: it moves when the record changes - a row edited in the app after the
        export is a clash, and the next export takes only the rows whose fingerprint moved."""
        raw = json.dumps([row.get(c.field) for c in self.columns], sort_keys=True, default=str)
        return hashlib.sha1(raw.encode()).hexdigest()[:12]

    def visible_to(self, k) -> bool:
        return not self.perms or any(k.can(p) for p in self.perms)

    def resolved(self, k) -> "Sheet":
        return replace(self, columns=tuple(c.resolved(k) for c in self.columns))


@dataclass(frozen=True)
class Book:
    product: str
    sheets: tuple[Sheet, ...]
    approve_perms: tuple[str, ...] = ("manage_business",)
    export_perms: tuple[str, ...] = ()              # beyond each sheet's own: who may export at all (none: anyone with a sheet)
    keep_exports: int = 14
    adapt: Optional[Callable[[Any], Any]] = None      # the shared user -> the product's own (e.g. Shop) when applying an approval
    extra: dict = field(default_factory=dict)

    def mine(self, k) -> list[Sheet]:
        return [s.resolved(k) for s in self.sheets if s.visible_to(k)]

    def sheet(self, name: str) -> Optional[Sheet]:
        return next((s for s in self.sheets if s.name == name), None)
