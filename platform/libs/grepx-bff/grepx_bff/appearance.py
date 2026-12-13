# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""How a business's app looks, from configuration (the server side of web/shell/appearance.js):

- an EDITION - the same app presented as another product (its name, logo, colours, words, menu and modules), listed in
  the product's product.json "editions" and given to a business by the platform operator;
- a LAYOUT - where the menu sits and how dense the pages are (LAYOUTS), which product.json "layouts" may narrow; the
  business owner picks one, unless the operator locked it.

The choice lives in the business's settings: `edition`, `layout` (both "" = the product's default) and
`appearance_locked`. This module only reads product.json and checks a choice; routers/appearance.py saves it."""
from __future__ import annotations

from typing import Optional

from .errors import ApiError

LAYOUTS = ("classic", "topbar", "compact", "simple")       # the same ids as web/shell/appearance.js LAYOUTS


def layouts(product: dict) -> list[str]:
    """The layouts a business of this product may use: the product's list, else all."""
    listed = [l for l in (product.get("layouts") or []) if l in LAYOUTS]
    return listed or list(LAYOUTS)


def editions(product: dict) -> list[dict]:
    """The product itself (id "") and each of its editions, as the operator chooses between them."""
    own = [{"id": "", "label": product.get("name") or "Standard", "hosts": []}]
    return own + [{"id": k, "label": str(e.get("label") or e.get("name") or k), "hosts": list(e.get("hosts") or [])}
                  for k, e in (product.get("editions") or {}).items()]


def of(business: Optional[dict]) -> dict:
    """A business's choice as /me and the screens give it."""
    s = (business or {}).get("settings") or {}
    return {"edition": str(s.get("edition") or ""), "layout": str(s.get("layout") or ""), "locked": bool(s.get("appearance_locked"))}


def checked(product: dict, edition: Optional[str] = None, layout: Optional[str] = None, locked: Optional[bool] = None) -> dict:
    """The settings to save for a choice; only what was given. An edition or layout this product does not offer is
    refused (UNKNOWN_EDITION / UNKNOWN_LAYOUT); "" goes back to the product's default."""
    out: dict = {}
    if edition is not None:
        edition = str(edition or "").strip()
        if edition and edition not in (product.get("editions") or {}):
            raise ApiError("UNKNOWN_EDITION", 400)
        out["edition"] = edition
    if layout is not None:
        layout = str(layout or "").strip()
        if layout and layout not in layouts(product):
            raise ApiError("UNKNOWN_LAYOUT", 400)
        out["layout"] = layout
    if locked is not None:
        out["appearance_locked"] = bool(locked)
    return out


def kept(business: Optional[dict], settings: dict) -> dict:
    """The business as saved must carry what was asked: a business-service that does not keep these settings yet drops
    them without a word, and the screen must not say "saved" then (APPEARANCE_NOT_KEPT)."""
    saved = (business or {}).get("settings") or {}
    if any(saved.get(k, "" if k != "appearance_locked" else False) != v for k, v in settings.items()):
        raise ApiError("APPEARANCE_NOT_KEPT", 409, "This product's business-service does not keep editions and layouts yet.")
    return of(business)
