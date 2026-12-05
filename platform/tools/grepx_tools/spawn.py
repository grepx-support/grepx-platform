# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Background processes on every OS: start detached from the terminal, check one is alive, stop one."""
from __future__ import annotations

import os
import signal
import subprocess
import time


def detached() -> dict:
    """Popen options for a process that outlives its terminal (Windows: own group, hidden console; else: own session).

    start_new_session does nothing on Windows: closing Git Bash or pressing Ctrl+C there stopped every service.
    CREATE_NO_WINDOW, not DETACHED_PROCESS: a process with no console at all makes the next one it starts (the
    Microsoft Store python.exe always starts the real one) open a new window; a hidden console is inherited instead.
    """
    if os.name == "nt":
        return {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.CREATE_NO_WINDOW}
    return {"start_new_session": True}


def alive(pid: int) -> bool:
    """Is this process running? Never os.kill(pid, 0) on Windows: there it TERMINATES the process."""
    if os.name != "nt":
        try:
            os.kill(pid, 0)
            return True
        except PermissionError:
            return True
        except OSError:
            return False
    import ctypes
    k32 = ctypes.windll.kernel32
    handle = k32.OpenProcess(0x1000, False, pid)          # PROCESS_QUERY_LIMITED_INFORMATION
    if not handle:
        return False
    code = ctypes.c_ulong()
    try:
        return bool(k32.GetExitCodeProcess(handle, ctypes.byref(code))) and code.value == 259   # STILL_ACTIVE
    finally:
        k32.CloseHandle(handle)


def stop_process(pid: int, wait: float = 5.0) -> bool:
    """Stop it; True when it had to be forced.

    Linux/mac: SIGTERM, up to WAIT seconds, then SIGKILL. Windows: taskkill /T /F at once - a polite taskkill only
    reaches windows, and services have none (it cost 5 s each and then forced anyway); /T takes the whole tree
    (the Microsoft Store python.exe is a launcher with the real one below it).
    """
    if os.name == "nt":
        subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True)
        return False
    os.kill(pid, signal.SIGTERM)
    for _ in range(int(wait * 10)):
        if not alive(pid):
            return False
        time.sleep(0.1)
    os.kill(pid, signal.SIGKILL)
    return True
