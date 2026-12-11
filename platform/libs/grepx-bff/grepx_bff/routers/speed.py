# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""How long requests take through Nexus (admin): per action, the typical and slow wait, how much of it the service
worked (the rest is the trip through Nexus), and the latest slow requests with their trace id (grepx_service.speed)."""
from fastapi import APIRouter, Depends

from grepx_bff.security import Principal, admin, gateway

router = APIRouter(prefix="/admin/speed", tags=["speed"])


@router.get("")
def speed(user: Principal = Depends(admin), gw=Depends(gateway)):
    from grepx_service.speed import SPEED
    return {**SPEED.report(), "pushed": getattr(gw.requests, "answers", None) is not None}
