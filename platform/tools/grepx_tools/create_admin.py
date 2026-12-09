# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Create (or promote) an admin through the services: person record -> credentials -> admin role (a saga).

    scripts/run.sh admin EMAIL PASSWORD NAME PHONE      # PHONE: +<country code><number> always works, e.g. +6591234567
    scripts/run.sh admin-code                           # or: the code for "Set up the admin" on the log-in page

The saga is grepx_bff.first_admin's (one copy, also behind the log-in page's first-admin form); the person record is
the deployment's (person: {table, service, requests, key}); the admin role name comes from config `roles:`.
"""
import sys

from grepx_auth import SecretBox
from grepx_bff.first_admin import admin_saga, print_code
from grepx_common import Phone, PhoneError
from grepx_config import load_config
from grepx_service import RequestClient, SagaRunner
from nexus_api import NexusClient

from log import say
from workspace import ROOT


def main(email: str, password: str, name: str, phone: str, project: str = "") -> int:
    cfg = load_config(ROOT / "config")
    try:
        Phone.normalize(phone)
    except PhoneError as exc:                                 # say what is wrong before anything is made
        say("ERROR", "admin", f"phone {phone!r}: {exc} Example: +6591234567")
        return 1
    client = NexusClient("create-admin")
    existing = client.select(cfg.get("person", {}).get("table", "people"), f"email = '{email.lower()}' AND status = 'ACCEPTED'")
    saga, context = admin_saga(cfg, name, email, phone, SecretBox.from_env().seal(password), existing[0].key if existing else "")
    outcome = SagaRunner(RequestClient(client, "create-admin")).run(saga, context)
    say("OK", "admin", "admin ready") if outcome.ok else say("ERROR", "admin", f"failed at {outcome.failed_step}: {outcome.reason}")
    return 0 if outcome.ok else 1


if __name__ == "__main__":
    if sys.argv[1:2] == ["code"]:
        sys.exit(print_code())
    if len(sys.argv) < 5:
        raise SystemExit(__doc__)
    sys.exit(main(*sys.argv[1:6]))
