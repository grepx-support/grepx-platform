# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""The watchdog restarts only what died, and keeps away after a deliberate stop until the next start."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "grepx_tools"))

import service_watch as watchdog  # noqa: E402


def test_restarts_the_dead_and_respects_a_stop(tmp_path, monkeypatch):
    monkeypatch.setattr(watchdog, "MARK", tmp_path / "stopped")
    monkeypatch.setattr(watchdog, "targets", lambda _: ["nexus-server", "job-service", "fleetwise-bff"])
    started = []
    watchdog.started()
    watchdog.run(lambda n: None if n == "job-service" else 7, started.append)
    assert started == ["job-service"]
    watchdog.stopped_on_purpose()
    watchdog.run(lambda n: None, started.append)
    assert started == ["job-service"]
    watchdog.started()
    watchdog.run(lambda n: None, started.append)
    assert started == ["job-service", "nexus-server", "job-service", "fleetwise-bff"]
