# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Reason code → plain-language copy (one table for the whole API). A code with no copy yet still says what it is:
INVALID_TIMEZONE -> "Invalid timezone." (never a bare "Something went wrong" for a refusal the user can fix)."""
from fastapi import HTTPException

COPY = {   # reason codes of the common services; each product registers its own (register_copy) at start-up
    "INVALID_CREDENTIALS": "Wrong email or password.", "EMAIL_TAKEN": "That email is already registered.",
    "WEAK_PASSWORD": "Use at least 8 characters.", "INVALID_TOKEN": "This link has expired or was already used.",
    "INVALID_NAME": "Please enter a full name (letters only).", "INVALID_EMAIL": "Enter a valid email address.",
    "INVALID_PHONE": "Enter a valid phone number.", "NOT_ALLOWED": "You can't change this task.",
    "SELF_DEMOTION": "You can't demote yourself.", "LAST_ADMIN": "Keep at least one admin.", "NOT_AN_IMAGE": "That file isn't an image.",
    "TOO_LARGE": "Images must be under 15 MB.", "REQUEST_TOO_LARGE": "The request is too large.", "UNKNOWN_PLACEHOLDER": "Only the listed {placeholders} can be used.",
    "MISSING_FIELD": "Some required details are missing.",
    "READ_ONLY_SUPPORT": "You are viewing as platform support (read only) - nothing can be changed.",
    "INVALID_TIMEZONE": "Pick a time zone from the list (e.g. Asia/Kolkata).", "INVALID_CURRENCY": "Pick a currency from the list (e.g. INR).",
    "FORBIDDEN": "You don't have permission to do this.", "UNKNOWN_BUSINESS": "That company was not found.",
    "WRONG_SETUP_CODE": "That setup code is not right - on the server run: scripts/run.sh admin-code",
    "ADMIN_EXISTS": "This site already has an admin - log in instead.",
    "APPEARANCE_LOCKED": "GrepX has set the layout for this business - ask GrepX support to change it.",
    "UNKNOWN_EDITION": "That edition is not set up in this product.", "UNKNOWN_LAYOUT": "That layout is not offered in this product.",
    "APPEARANCE_NOT_KEPT": "This product cannot keep an edition or layout yet - its business-service needs an update.",
}
VAGUE = {"UNKNOWN", "ERROR", "INTERNAL", "INTERNAL_ERROR", "FAILED"}


def message_for(code: str) -> str:
    """The copy for a reason code; without copy: the code in words ("INVALID_TIMEZONE" -> "Invalid timezone.")."""
    if code in COPY:
        return COPY[code]
    if code.endswith("_TIMEOUT"):
        return "The service didn't answer in time - please try again."
    if code in VAGUE or not code.replace("_", "").isalnum():
        return "Something went wrong. Please try again."
    return code.replace("_", " ").capitalize() + "."


def register_copy(extra: dict) -> None:
    """Products add their own reason-code copy; the platform keeps the common ones."""
    COPY.update(extra)


class ApiError(HTTPException):
    def __init__(self, reason: str, status: int = 409, detail: str = ""):
        code = reason or "UNKNOWN"
        message = message_for(code)
        from grepx_bff.gateway import CURRENT_TRACE
        super().__init__(status, {"reason": code, "message": message, "detail": detail, "trace_id": CURRENT_TRACE.get()})
