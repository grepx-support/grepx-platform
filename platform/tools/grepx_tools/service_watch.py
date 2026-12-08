# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Watchdog: bring back any service that died - run by cron every 2 minutes:
    */2 * * * * cd /path/to/product && scripts/run.sh watchdog >> logs/watchdog.log 2>&1
A deliberate stop (scripts/run.sh stop, a deploy's stop / backup / migrations) leaves run/stopped, so the watchdog keeps
away until the next start; it says something only when it restarted a service."""
from __future__ import annotations

from datetime import datetime

from workspace import RUN, targets

MARK = RUN / "stopped"


def stopped_on_purpose() -> None:
    RUN.mkdir(exist_ok=True)
    MARK.write_text(datetime.now().isoformat(timespec="seconds"))


def started() -> None:
    MARK.unlink(missing_ok=True)


def dead(pid_of) -> list[str]:
    return [name for name in targets("all") if not pid_of(name)]


def run(pid_of, start) -> int:
    if MARK.exists():
        return 0
    gone = dead(pid_of)
    if not gone:
        return 0
    print(f"{datetime.now():%Y-%m-%d %H:%M:%S} watchdog: restarting {', '.join(gone)}", flush=True)
    for name in gone:
        start(name)
    return 0
