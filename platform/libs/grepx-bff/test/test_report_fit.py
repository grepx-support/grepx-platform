# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Run sheets used to clip text to int(w * 0.55) characters: silent truncation that cut addresses mid-word (seen in a FleetWise
driver's run sheet, "Marina Bay Sands, 10 Bayfront Avenue" printed as "Marina Bay Sands, 10 Bayfront A"). `fit` now measures
with the current font and appends "..." when it has to cut."""
from fpdf import FPDF

from grepx_bff.documents.report import ELLIPSIS, fit


def _pdf():
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", "", 9)
    return pdf


def test_short_text_untouched():
    pdf = _pdf()
    assert fit(pdf, "Short", 40) == "Short"


def test_long_text_gets_ellipsis_and_fits():
    pdf = _pdf()
    w = 30                                                    # mm
    out = fit(pdf, "Marina Bay Sands, 10 Bayfront Avenue", w)
    assert out.endswith(ELLIPSIS) and out != "Marina Bay Sands, 10 Bayfront Avenue"
    inner = w - 2 * pdf.c_margin
    assert pdf.get_string_width(out) <= inner + 0.01          # fits in the cell


def test_empty_and_none():
    pdf = _pdf()
    assert fit(pdf, "", 40) == "" and fit(pdf, None, 40) == ""


def test_column_too_narrow_for_ellipsis():
    pdf = _pdf()
    assert fit(pdf, "anything", 0.5) == ""                    # no room even for the three dots
