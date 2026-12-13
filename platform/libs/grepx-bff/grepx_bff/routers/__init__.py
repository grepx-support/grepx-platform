# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Routers every product BFF gets for free (mounted by grepx_bff.create_app)."""
from .. import first_admin
from . import access, auth, files, gateway_commands, integrations, media, messages, photo, profile, tasks, sign_in, two_step, inbox
from . import appearance, grid_views, layouts, speed

COMMON_ROUTERS = [auth.router, sign_in.router, two_step.router, profile.router, photo.router, tasks.router, messages.router, integrations.router, access.router, media.router, files.router, gateway_commands.router, inbox.router, first_admin.router, layouts.router, grid_views.router, speed.router, appearance.router]
