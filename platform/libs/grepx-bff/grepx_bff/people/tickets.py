# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Helpdesk rules - pure: the request kinds with their answer-by time, a ticket as people see it (its conversation from
the task's history), late or not, and the desk's counts. A ticket is a task-service task with ref_type "helpdesk"."""
from __future__ import annotations

from datetime import datetime, timedelta

REF = "helpdesk"
KINDS = {"pay": ("Pay and payslips", 48), "leave": ("Leave and attendance", 24), "documents": ("Letters and documents", 72),
         "access": ("IT and access", 24), "policy": ("Policies and benefits", 72), "other": ("Something else", 72)}
OPEN = ("todo", "in_progress", "blocked")


def kinds() -> list[dict]:
    return [{"id": k, "label": label, "hours": h} for k, (label, h) in KINDS.items()]


def due(kind: str, now: datetime, urgent: bool = False) -> str:
    """When an answer is owed: the kind's hours (urgent: half)."""
    hours = KINDS.get(kind, KINDS["other"])[1]
    return (now + timedelta(hours=hours / 2 if urgent else hours)).isoformat(timespec="minutes")


def late(task: dict, now: datetime) -> bool:
    return task.get("state") in OPEN and bool(task.get("due_at")) and task["due_at"] < now.isoformat(timespec="minutes")


def thread(task: dict) -> list[dict]:
    """The conversation: the question, then each reply and status note, oldest first."""
    out = [{"at": (task.get("events") or [{}])[0].get("at", ""), "by": task.get("created_by", ""), "text": task.get("description", "")}]
    for e in task.get("events") or []:
        if e.get("action") == "comment":
            out.append({"at": e.get("at", ""), "by": e.get("by", ""), "text": e.get("detail", "")})
        elif e.get("action") == "status" and ": " in e.get("detail", ""):
            out.append({"at": e.get("at", ""), "by": e.get("by", ""), "text": e["detail"].split(": ", 1)[1], "state": e["detail"].split(" -> ")[1].split(":")[0]})
    return out


def ticket(task: dict, now: datetime, names: dict | None = None) -> dict:
    names = names or {}
    return {"id": task.get("task_id"), "subject": task.get("title", ""), "kind": task.get("ref_id", "other"), "kind_label": task.get("ref_label", ""),
            "state": task.get("state", "todo"), "urgent": bool(task.get("important")), "due_at": task.get("due_at", ""), "late": late(task, now),
            "by": task.get("created_by", ""), "by_name": names.get(task.get("created_by", ""), ""), "owner": task.get("assignee_id", ""),
            "owner_name": task.get("assignee_name", ""), "at": (task.get("events") or [{}])[0].get("at", ""),
            "thread": [{**m, "by_name": names.get(m["by"], "")} for m in thread(task)]}


def counts(tickets: list[dict]) -> dict:
    live = [t for t in tickets if t["state"] in OPEN]
    return {"open": len(live), "late": sum(t["late"] for t in live), "unowned": sum(not t["owner"] for t in live),
            "done": sum(t["state"] == "done" for t in tickets)}
