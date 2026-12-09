# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""A refusal always says why: its copy, or its code in words - only a vague code is "Something went wrong"."""
from grepx_bff.errors import message_for


def test_refusals_say_why():
    assert message_for("INVALID_TIMEZONE").startswith("Pick a time zone")
    assert message_for("NAME_TOO_LONG") == "Name too long."
    assert message_for("PAYMENT_TIMEOUT").startswith("The service didn't answer")
    assert message_for("UNKNOWN") == "Something went wrong. Please try again."
