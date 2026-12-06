# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.


"""Who reports to whom - a product's answer (strategy): People knows each person's manager (hr-service manager_id);
a product without one leaves the default, nobody. Shared pages use it so a team lead decides for their own people."""
from __future__ import annotations

from typing import Callable

from ..business import Business

Reports = Callable[[Business], set]
_provider: list[Reports] = [lambda k: set()]


def provide(fn: Reports) -> Reports:
    """Decorator: the product's fn(k) -> employee ids who report to the signed-in person."""
    _provider[0] = fn
    return fn


def of(k: Business) -> set:
    try:
        return set(_provider[0](k) or ())
    except Exception:                                              # noqa: BLE001 - not on the team: nobody reports to them
        return set()
