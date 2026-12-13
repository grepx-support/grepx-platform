# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Editions and layouts (grepx_bff.appearance), for every product:

    GET /appearance                          the business's edition, layout and lock, with the choices (any staff)
    PUT /appearance          {layout}        the owner (manage_business) picks the layout for everyone - not when locked
    GET /platform/appearance                 every business with its edition, layout and lock (platform operator)
    PUT /platform/appearance/{business}  {edition?, layout?, locked?}   the operator sets them

Kept in the business's settings through business-service UPDATE; the business comes from the login, except for the
operator, who names it. The choices come from the product's product.json."""
from __future__ import annotations

import json

import grepx_contracts as gc
from fastapi import APIRouter, Depends, Request

from .. import appearance
from ..business import Business, allow
from ..errors import ApiError
from ..security import Principal, admin, gateway

router = APIRouter(tags=["appearance"])
member, owner = allow(), allow("manage_business")


def product(request: Request) -> dict:
    """The product.json this server serves (create_app keeps where it is); {} when it has none."""
    path = getattr(request.app.state, "product_json", None)
    try:
        return json.loads(path().read_text(encoding="utf-8")) if path else {}
    except (OSError, ValueError):
        return {}


def choices(p: dict) -> dict:
    return {"editions": appearance.editions(p), "layouts": appearance.layouts(p)}


def operator(user: Principal = Depends(admin)) -> Principal:
    if user.tenant:                                           # a support session inside a business is not the operator's desk
        raise ApiError("FORBIDDEN", 403)
    return user


@router.get("/appearance")
def mine(request: Request, k: Business = Depends(member)):
    now = appearance.of(k.business)
    return {**now, **choices(product(request)), "can_set": k.can("manage_business") and not now["locked"]}


@router.put("/appearance")
def set_mine(body: dict, request: Request, k: Business = Depends(owner)):
    if appearance.of(k.business)["locked"]:
        raise ApiError("APPEARANCE_LOCKED", 403)
    settings = appearance.checked(product(request), layout=str((body or {}).get("layout") or ""))
    saved = k.cmd(gc.business.REQUESTS, gc.business.SERVICE, {"action": gc.business.BusinessAction.UPDATE.value, "settings": settings})
    return appearance.kept(saved.get("business"), settings)


@router.get("/platform/appearance")
def everyone(request: Request, user: Principal = Depends(operator), gw=Depends(gateway)):
    rows = [{"id": b["_key"], "name": b.get("name", ""), "closed": bool(b.get("closed")), **appearance.of(b)}
            for b in gw.rows(gc.business.BUSINESSES)]
    return {"businesses": sorted(rows, key=lambda r: r["name"].lower()), **choices(product(request))}


@router.put("/platform/appearance/{tenant_id}")
def set_for(tenant_id: str, body: dict, request: Request, user: Principal = Depends(operator), gw=Depends(gateway)):
    if gw.one(gc.business.BUSINESSES, tenant_id) is None:
        raise ApiError("UNKNOWN_BUSINESS", 404)
    body = body or {}
    settings = appearance.checked(product(request), edition=body.get("edition"), layout=body.get("layout"),
                                  locked=body.get("locked") if "locked" in body else None)
    if not settings:
        raise ApiError("NOTHING_TO_SAVE", 400)
    out = gw.command(gc.business.REQUESTS, gc.business.SERVICE, {"action": gc.business.BusinessAction.UPDATE.value, "tenant_id": tenant_id,
                                                                 "settings": settings, "actor_id": user.user_id})
    return appearance.kept(out.fields.get("business"), settings)
