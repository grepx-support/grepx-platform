# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Editions and layouts from product.json: what a business may choose, what is saved, and a business-service that drops
the settings is caught rather than reported as saved."""
import pytest

from grepx_bff import appearance
from grepx_bff.errors import ApiError

PRODUCT = {"name": "FleetWise", "layouts": ["classic", "topbar", "simple", "made-up"],
           "editions": {"courier": {"label": "Courier", "hosts": ["courier.example.com"]}, "bus": {"name": "Bus Charter"}}}


def reason(e) -> str:
    return e.value.detail["reason"]


def test_choices_come_from_product_json():
    assert appearance.layouts(PRODUCT) == ["classic", "topbar", "simple"]                  # unknown names dropped
    assert appearance.layouts({}) == list(appearance.LAYOUTS)
    assert appearance.editions(PRODUCT) == [{"id": "", "label": "FleetWise", "hosts": []},
                                            {"id": "courier", "label": "Courier", "hosts": ["courier.example.com"]},
                                            {"id": "bus", "label": "Bus Charter", "hosts": []}]


def test_a_business_choice_as_given_to_the_screens():
    assert appearance.of(None) == {"edition": "", "layout": "", "locked": False}
    assert appearance.of({"settings": {"edition": "courier", "layout": "topbar", "appearance_locked": True}}) == \
        {"edition": "courier", "layout": "topbar", "locked": True}


def test_only_what_the_product_offers_is_saved():
    assert appearance.checked(PRODUCT, edition="courier", layout="simple", locked=True) == \
        {"edition": "courier", "layout": "simple", "appearance_locked": True}
    assert appearance.checked(PRODUCT, layout="") == {"layout": ""}                        # back to the default
    assert appearance.checked(PRODUCT) == {}
    with pytest.raises(ApiError) as e:
        appearance.checked(PRODUCT, edition="kitchen")
    assert reason(e) == "UNKNOWN_EDITION"
    with pytest.raises(ApiError) as e:
        appearance.checked(PRODUCT, layout="compact")                                      # a real layout, not offered here
    assert reason(e) == "UNKNOWN_LAYOUT"


def test_settings_the_business_service_dropped_are_not_called_saved():
    wanted = {"edition": "courier", "layout": "topbar", "appearance_locked": True}
    assert appearance.kept({"settings": dict(wanted)}, wanted) == {"edition": "courier", "layout": "topbar", "locked": True}
    with pytest.raises(ApiError) as e:
        appearance.kept({"settings": {"gst_pct": 9}}, wanted)
    assert reason(e) == "APPEARANCE_NOT_KEPT"
    assert appearance.kept({"settings": {}}, {"layout": "", "appearance_locked": False})["layout"] == ""
