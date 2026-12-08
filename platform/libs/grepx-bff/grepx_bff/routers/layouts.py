# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Company layouts, for every product: what a screen's customisable parts (the home's widgets, a side panel beside a
sheet) show for everyone in the business. The admin (manage_business) decides: widgets removed for everyone (`off` -
people cannot add them back), and the default order / sizes / hidden that each person starts from and goes back to on
Reset. Each person's own arrangement stays theirs (kept on their device); this is the company's.

    GET    /layouts/{place}   -> {layout: {order, sizes, hidden, off} | null, can_set}
    PUT    /layouts/{place}   (manage_business)  the company's layout
    DELETE /layouts/{place}   (manage_business)  back to the product's default

Kept in settings-service as `layout.<business>.<place>` (JSON); the business comes from the login, never the client."""
from __future__ import annotations

import json
import re

import grepx_contracts as gc
from fastapi import APIRouter, Depends

from ..business import Business, allow
from ..errors import ApiError

router = APIRouter(prefix="/layouts", tags=["layouts"])
member, owner = allow(), allow("manage_business")
PLACE = re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$")
ID = re.compile(r"^[A-Za-z0-9_.:-]{1,60}$")
SIZES, MOST = ("s", "m", "l"), 200


def place_of(place: str) -> str:
    if not PLACE.fullmatch(place or ""):
        raise ApiError("INVALID_PLACE", 400)
    return place


def name_of(k: Business, place: str) -> str:
    return f"layout.{k.tenant}.{place_of(place)}"


def ids(raw) -> list[str]:
    return list(dict.fromkeys(str(x) for x in (raw if isinstance(raw, list) else [])[:MOST] if ID.fullmatch(str(x))))


def clean(body: dict) -> dict:
    """Only known shapes: lists of widget ids, sizes s / m / l."""
    sizes = body.get("sizes") if isinstance(body.get("sizes"), dict) else {}
    return {"order": ids(body.get("order")), "hidden": ids(body.get("hidden")), "off": ids(body.get("off")),
            "sizes": {k: v for k, v in list(sizes.items())[:MOST] if ID.fullmatch(str(k)) and v in SIZES}}


def read(k: Business, place: str) -> dict | None:
    row = k.gw.one(gc.settings.APP_SETTINGS, name_of(k, place)) or {}
    try:
        return clean(json.loads(row.get("value") or "")) if row.get("value") else None
    except ValueError:
        return None


@router.get("/{place}")
def get(place: str, k: Business = Depends(member)):
    return {"layout": read(k, place), "can_set": k.can("manage_business")}


@router.put("/{place}")
def put(place: str, body: dict, k: Business = Depends(owner)):
    layout = clean(body)
    k.gw.command(gc.settings.REQUESTS, gc.settings.SERVICE, {"action": "SET", "name": name_of(k, place), "value": json.dumps(layout),
                                                             "actor_id": k.user.user_id})
    return {"layout": layout, "can_set": True}


@router.delete("/{place}")
def reset(place: str, k: Business = Depends(owner)):
    k.gw.command(gc.settings.REQUESTS, gc.settings.SERVICE, {"action": "DELETE", "name": name_of(k, place), "actor_id": k.user.user_id})
    return {"layout": None, "can_set": True}
