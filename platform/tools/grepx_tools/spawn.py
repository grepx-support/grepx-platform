# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""How background processes start: detached from the terminal that started them, on every OS."""
from __future__ import annotations

import os
import subprocess


def detached() -> dict:
    """Popen options for a process that outlives its terminal (Windows: own group, no console; else: own session).

    start_new_session does nothing on Windows: closing Git Bash or pressing Ctrl+C there stopped every service.
    """
    if os.name == "nt":
        return {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.DETACHED_PROCESS}
    return {"start_new_session": True}
