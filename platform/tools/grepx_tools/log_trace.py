# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""One request's story from logs/*.log, for a Nexus server without TRACE.

Lines carry the trace id or the request keys (table key) it created; both are followed. Nexus writes local time,
services write UTC: everything is shown in local time, in order, with refusals marked "!".
"""
from __future__ import annotations

import json
import re
from datetime import datetime
from pathlib import Path

HEX = r"[0-9a-f]"
NEXUS_LINE = re.compile(r"^\[(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d+)\] \[\w+\] \[tid=\d+\] (?:conn=\d+ )?(?:app=(\S+) )?(?:key=\S+ )?(.*)$")
BAD = re.compile(r"REJECTED|FAILED|ERR |ERROR|WARN|refused|Traceback")
OUTCOME = re.compile(r"status=s:(\w+);.*?reason=s:(\w+)")


def keys_of(trace_id: str, lines: list[str]) -> set[str]:
    """Request keys (32 hex) submitted with this trace id."""
    found = re.compile(rf"\b({HEX}{{32}}) [^\n]*trace_id=s:{trace_id}")
    return {m.group(1) for line in lines for m in [found.search(line)] if m} - {trace_id}


def parse(service: str, line: str) -> tuple[datetime, str, str] | None:
    """(local time, who, what) from a service JSON line or a Nexus text line."""
    if line.startswith("{"):
        try:
            row = json.loads(line)
            return datetime.fromisoformat(row["ts"]).astimezone().replace(tzinfo=None), row.get("service", service), row.get("msg", "")
        except (ValueError, KeyError):
            return None
    m = NEXUS_LINE.match(line)
    if not m:
        return None
    return datetime.fromisoformat(m.group(1)[:26]), f"nexus ({m.group(2) or '-'})", m.group(3)


def story(trace_id: str, logs: Path) -> list[tuple[datetime, str, str]]:
    files = {f.stem: f.read_text(encoding="utf-8", errors="replace").splitlines()
             for f in sorted(logs.glob("*.log")) if not f.name.endswith(".console.log")}
    wanted = {trace_id} | keys_of(trace_id, [line for lines in files.values() for line in lines if trace_id in line])
    seen, events = set(), []
    for service, lines in files.items():
        for line in lines:
            if any(w in line for w in wanted) and (event := parse(service, line)) and (event[1], event[2]) not in seen:
                seen.add((event[1], event[2]))
                events.append(event)
    return sorted(events)


def render(trace_id: str, events: list[tuple[datetime, str, str]], width: int = 180) -> str:
    outcome = next((m.groups() for _, _, what in reversed(events) for m in [OUTCOME.search(what)] if m), None)
    head = f"trace {trace_id}  {' '.join(outcome) if outcome else ''}  {len(events)} log lines (from logs/)"
    rows = [f"{'!' if BAD.search(what) else ' '} {at:%H:%M:%S.%f}"[:-3] + f"  {who:34} {what[:width]}" for at, who, what in events]
    return "\n".join([head, *rows] if rows else [head, "  nothing in logs/ - older than the logs kept, or another machine"])
