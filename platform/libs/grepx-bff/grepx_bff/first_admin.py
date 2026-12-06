# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""The first admin, made from the browser: a new install has no admin, so its log-in page offers "Set up the admin".

Only while nobody holds the admin role, and only with the setup code the server shows its operator (`scripts/run.sh
admin-code`, and deploy.sh's last lines) - so a stranger who finds a fresh site first cannot claim it. The code is worked
out from the server's secret key: nothing to store, and a new key gives a new code. The same saga as
`scripts/run.sh admin`: person record -> password -> admin role (one copy, `admin_saga`)."""
from __future__ import annotations

import base64
import hashlib
import hmac
import os
from typing import Any, Callable

import grepx_contracts as gc
from fastapi import APIRouter, Depends
from grepx_common import Phone, PhoneError, Roles
from grepx_common.phone import rules
from grepx_service import Saga, SagaRunner, Step

from .errors import ApiError
from .security import gateway

router = APIRouter(prefix="/setup/first-admin", tags=["setup"])
PERSON_KEYS = ("table", "service", "requests", "key")


def setup_code(secret: str | None = None) -> str:
    """XXXXX-XXXXX from the server's secret key (the one SecretBox seals with)."""
    key = secret or os.environ.get("SECRET_BOX_KEY") or os.environ.get("AUTH_TRANSPORT_KEY") or os.environ.get("JWT_SECRET") or ""
    raw = base64.b32encode(hmac.new(key.encode(), b"grepx-first-admin", hashlib.sha256).digest()).decode()[:10]
    return f"{raw[:5]}-{raw[5:]}"


def same_code(given: str, secret: str | None = None) -> bool:
    clean = lambda c: "".join(ch for ch in str(c or "").upper() if ch.isalnum())          # noqa: E731 - dashes / spaces don't matter
    return hmac.compare_digest(clean(given), clean(setup_code(secret)))


def person_config(cfg: Any) -> dict:
    person = cfg.get("person") or {}
    missing = [k for k in PERSON_KEYS if not person.get(k)]
    if missing:
        raise ValueError(f"the deployment file (grepx.workspace.yaml deployment:) person: needs {', '.join(missing)}")
    return person


def admin_saga(cfg: Any, name: str, email: str, phone: str, password_enc: str, existing: str = "") -> tuple[Saga, dict]:
    """(saga, context): make the person (unless `existing` is their key), give them the password, make them admin."""
    person, admin = person_config(cfg), Roles.of(cfg).admin
    user_id: Callable[[dict], str] = lambda s: existing or s["person"][person["key"]]       # noqa: E731
    create = Step("person", person["requests"], person["service"],
                  lambda s: {"action": "CREATE", "name": name, "email": email, "phone": phone, "source": "staff"})
    steps = ([] if existing else [create]) + [
        Step("login", gc.auth.REQUESTS, gc.auth.SERVICE, lambda s: {"action": "SET_PASSWORD", "user_id": user_id(s), "email": email,
                                                                  "password_enc": password_enc}),
        Step("role", gc.access.REQUESTS, gc.access.SERVICE, lambda s: {"action": "SET_ROLE", "user_id": user_id(s), "role": admin}),
    ]
    return Saga("create-admin", steps), {}


def has_admin(gw) -> bool:
    admin = Roles.of(gw.cfg).admin
    return any(r.get("role") == admin for r in gw.rows(gc.access.USER_ACCESS))


def clean(body: dict) -> dict:
    """The form, checked before anything is made - each mistake named (the phone one says what a number looks like)."""
    name, email, password = " ".join(str(body.get("name") or "").split()), str(body.get("email") or "").strip().lower(), str(body.get("password") or "")
    if len(name) < 2 or any(c.isdigit() for c in name):
        raise ApiError("INVALID_NAME", 400, "Your name - letters only, at least 2.")
    if "@" not in email or "." not in email.split("@")[-1]:
        raise ApiError("INVALID_EMAIL", 400)
    try:
        phone = Phone.normalize(str(body.get("phone") or ""))
    except PhoneError as exc:
        raise ApiError("INVALID_PHONE", 400, str(exc))
    if len(password) < 8:
        raise ApiError("WEAK_PASSWORD", 400, "At least 8 characters.")
    return {"name": name, "email": email, "phone": phone, "password": password}


@router.get("")
def needed(gw=Depends(gateway)):
    """{needed: no admin yet, phone_help: what a phone number looks like here}."""
    return {"needed": not has_admin(gw), "phone_help": rules().help}


@router.post("")
def create(body: dict, gw=Depends(gateway)):
    if has_admin(gw):
        raise ApiError("ADMIN_EXISTS", 409)
    if not same_code(body.get("code", "")):
        gw.limit("first-admin-code", rate=5, per=300)        # guessing the code: 5 wrong tries in 5 minutes, then 429
        raise ApiError("WRONG_SETUP_CODE", 403)
    f = clean(body)
    found = gw.rows(gw.people, email=f["email"])                # already a person (signed up before): just the login and role
    saga, context = admin_saga(gw.cfg, f["name"], f["email"], f["phone"], gw.box.seal(f["password"]), found[0]["_key"] if found else "")
    outcome = SagaRunner(gw.requests).run(saga, context)
    if not outcome.ok:
        raise ApiError(outcome.reason or "ADMIN_NOT_MADE", 409, f"stopped at: {outcome.failed_step}")
    return {"ok": True, "email": f["email"]}


def print_code() -> int:
    """`scripts/run.sh admin-code`: the code to type on the log-in page's "Set up the admin"."""
    print(setup_code())
    return 0
