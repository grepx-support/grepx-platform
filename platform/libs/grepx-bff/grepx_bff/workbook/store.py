# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Where imports and saved exports are kept: in the product's file storage, per business - an import as one JSON
record (the comparison, who, its approval, what applying did), a saved export as its .xlsx; each with a small index
(newest first). The storage has no listing, hence the index."""
from __future__ import annotations

import json
import re
from typing import Optional

SAFE = re.compile(r"^[A-Za-z0-9._-]{1,120}$")
MOST_IMPORTS = 100


class Shelf:
    def __init__(self, storage, tenant: str, kind: str):
        self.storage, self.base = storage, f"workbook/{tenant}/{kind}"

    def _key(self, name: str) -> str:
        if not SAFE.match(name or ""):
            raise KeyError(name)
        return f"{self.base}/{name}"

    def index(self) -> list[dict]:
        raw = self.storage.get(f"{self.base}/index.json")
        return json.loads(raw) if raw else []

    def _set_index(self, items: list[dict]) -> None:
        self.storage.put(f"{self.base}/index.json", json.dumps(items).encode(), "application/json")

    def put(self, name: str, data: bytes, entry: dict, keep: int, content_type: str = "application/octet-stream") -> list[str]:
        """Keep data under name, listed first with entry; beyond keep, the oldest go. Returns the names dropped."""
        self.storage.put(self._key(name), data, content_type)
        items = [entry | {"name": name}] + [i for i in self.index() if i.get("name") != name]
        kept, gone = items[:keep], items[keep:]
        self._set_index(kept)
        for g in gone:
            try:
                self.storage.delete(self._key(g["name"]))
            except (KeyError, OSError):
                pass
        return [g["name"] for g in gone]

    def get(self, name: str) -> Optional[bytes]:
        try:
            return self.storage.get(self._key(name))
        except KeyError:
            return None

    def update(self, name: str, entry: dict) -> None:
        self._set_index([(i | entry) if i.get("name") == name else i for i in self.index()])


class Imports:
    """Import records: {import_id, file, at, by, by_name, state: waiting|applied|rejected|withdrawn|nothing, approval_id,
    summary, diffs, result}."""
    def __init__(self, storage, tenant: str):
        self.shelf = Shelf(storage, tenant, "imports")

    def save(self, rec: dict) -> None:
        entry = {k: rec.get(k) for k in ("import_id", "file", "at", "by_name", "state", "approval_id", "summary")}
        name = f"{rec['import_id']}.json"
        if any(i.get("name") == name for i in self.shelf.index()):
            self.shelf.storage.put(self.shelf._key(name), json.dumps(rec).encode(), "application/json")
            self.shelf.update(name, entry)
        else:
            self.shelf.put(name, json.dumps(rec).encode(), entry, MOST_IMPORTS, "application/json")

    def get(self, import_id: str) -> Optional[dict]:
        raw = self.shelf.get(f"{import_id}.json")
        return json.loads(raw) if raw else None

    def list(self) -> list[dict]:
        return self.shelf.index()
