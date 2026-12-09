# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""A grid's saved views for everyone in the business, for every product: the admin (manage_business) saves the ways of
looking at a list that the team uses ("Unassigned tomorrow", "By driver"); every member reads them. Each person's own
views stay on their device. A view is a name and the grid's state (search, filters, sort, quick chips, group, columns) -
kept as given, size-limited.

    GET /grid-views/{place} -> {views: [{name, state}], can_set}      PUT /grid-views/{place} {views} (manage_business)

Kept in settings-service as `views.<business>.<place>` (JSON)."""
from __future__ import annotations

import json

import grepx_contracts as gc
from fastapi import APIRouter, Depends

from ..business import Business, allow
from ..errors import ApiError
from .layouts import place_of

router = APIRouter(prefix="/grid-views", tags=["layouts"])
member, owner = allow(), allow("manage_business")
MOST, STATE_BYTES = 30, 6000


def clean(raw) -> list[dict]:
    out, seen = [], set()
    for v in (raw if isinstance(raw, list) else [])[:MOST]:
        name = " ".join(str((v or {}).get("name") or "").split())[:40] if isinstance(v, dict) else ""
        state = v.get("state") if isinstance(v, dict) else None
        if not name or name.lower() in seen or not isinstance(state, dict):
            continue
        if len(json.dumps(state)) > STATE_BYTES:
            raise ApiError("VIEW_TOO_BIG", 400)
        seen.add(name.lower())
        out.append({"name": name, "state": state})
    return out


def name_of(k: Business, place: str) -> str:
    return f"views.{k.tenant}.{place_of(place)}"


@router.get("/{place}")
def get(place: str, k: Business = Depends(member)):
    row = k.gw.one(gc.settings.APP_SETTINGS, name_of(k, place)) or {}
    try:
        views = clean(json.loads(row.get("value") or "[]"))
    except ValueError:
        views = []
    return {"views": views, "can_set": k.can("manage_business")}


@router.put("/{place}")
def put(place: str, body: dict, k: Business = Depends(owner)):
    views = clean(body.get("views"))
    k.gw.command(gc.settings.REQUESTS, gc.settings.SERVICE, {"action": "SET", "name": name_of(k, place), "value": json.dumps(views),
                                                             "actor_id": k.user.user_id})
    return {"views": views, "can_set": True}
