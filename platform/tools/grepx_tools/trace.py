# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""scripts/run.sh trace TRACE_ID - follow one request through every service.

The screen shows the first 12 characters of a trace id; Nexus needs the whole id, so a short one is looked up in logs/.
When Nexus can't answer TRACE, the story is read from logs/ (log_trace.py).
"""
import re
import sys

from grepx_service.tracing import explain, render
from nexus_api import NexusClient
from log_trace import render as render_logs, story
from root import ROOT


def full_id(short: str) -> str:
    """The full trace id that starts with SHORT, from logs/*.log; SHORT itself when none is found."""
    pattern = re.compile(r"(?<![0-9a-f])" + re.escape(short) + r"[0-9a-f]+")
    for log in sorted((ROOT / "logs").glob("*.log")):
        with open(log, encoding="utf-8", errors="replace") as lines:
            for line in lines:
                found = pattern.search(line)
                if found:
                    return found.group()
    return short


if __name__ == "__main__":
    trace_id = full_id(sys.argv[1].strip().lower())
    events = NexusClient("trace-cli").trace(trace_id)   # [] when this Nexus has no TRACE command
    print(render(explain(trace_id, events)) if events else render_logs(trace_id, story(trace_id, ROOT / "logs")))
