# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""The shared people features in a product's workbook (grepx_bff.workbook): the team to edit, leave to read. Any product
with the team feature adds them to its Book:  Book("FleetWise", (..., *people_sheets()))
Employees save through employee-service (the same checks as the Team page); leaving is done in the app (Team > End)."""
from __future__ import annotations

import grepx_contracts as gc

from ..workbook import Column as C, Sheet
from .team import ask

MANAGE = ("manage_people", "manage_business")


def _keyed(rows: list[dict], key: str) -> list[dict]:
    return [{**r, key: r.get(key) or r.get("_key")} for r in rows]


def _places(k) -> list[tuple[str, str]]:
    return [(r.get("_key"), str(r.get("name") or "")) for r in k.rows(gc.business.LOCATIONS)]


def _people(k) -> list[tuple[str, str]]:
    return [(r.get("_key"), str(r.get("name") or "")) for r in k.rows(gc.employee.EMPLOYEES)]


def _save_employee(k, values: dict, current: dict | None):
    return ask(k, "SAVE", **({"employee_id": current["employee_id"]} if current else {}), **values)["employee"]


employees = Sheet(
    "Employees", "employee_id",
    (C("Name", "name", width=24), C("Email", "email", width=26), C("Phone", "phone"), C("Position", "position"), C("Department", "department"),
     C("Home place", "home_site", "list", options=_places, width=20), C("Started", "start_date", "date"),
     C("Leaves on", "end_date", "date", editable=False), C("Notes", "notes", "long", width=30)),
    rows=lambda k: _keyed(k.rows(gc.employee.EMPLOYEES), "employee_id"), save=_save_employee, perms=MANAGE,
    help="someone leaving: Team > End in the app")
leaves = Sheet(
    "Leave", "leave_id",
    (C("Employee", "employee_id", "list", options=_people, width=24), C("Type", "type_name"), C("From", "first", "date"), C("To", "last", "date"),
     C("Days", "days", "number", width=6), C("State", "state"), C("Note", "note", "long", width=30)),
    rows=lambda k: _keyed(k.rows(gc.leave.LEAVES), "leave_id"), perms=MANAGE, help="ask for and decide leave in the app")


def people_sheets() -> tuple[Sheet, ...]:
    return (employees, leaves)
