# syntax=docker/dockerfile:1.7
# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

# One image per product release: the product workspace + grepx-platform + grepx-services + the compiled Nexus hub, every
# service's venv made once here - so a server only pulls and runs it (no git, compilers or pip on servers).
# Build context = a folder holding the four repos side by side (CI checks them out):
#   ctx/grepx-people  ctx/grepx-platform  ctx/grepx-services  ctx/grepx-nexus-cpp
#   docker build -f ctx/grepx-platform/deploy/image/Dockerfile --build-arg PRODUCT=grepx-people ctx
# Runtime: deploy/image/entrypoint.sh (data in the /data volume, configuration from the environment).

ARG PYTHON=python:3.12-slim-bookworm

FROM ${PYTHON} AS build
RUN apt-get update && apt-get install -y --no-install-recommends git cmake g++ ninja-build make curl ca-certificates libpq-dev \
    && rm -rf /var/lib/apt/lists/*
ARG PRODUCT
WORKDIR /opt/grepx
COPY . .
# the product's own deploy.sh, set-up steps only: link the workspace, build Nexus, every service's venv + tables
RUN test -n "$PRODUCT" && cd "$PRODUCT" && cp -n .env.example .env \
    && SKIP_INFRA=1 NO_RESTART=1 GREPX_NEXUS=../grepx-nexus-cpp bash deploy.sh --no-pull \
    && rm -rf ../grepx-nexus-cpp/build data/*.db logs/* .env \
    && find /opt/grepx -name __pycache__ -type d -prune -exec rm -rf {} + \
    && find /opt/grepx -name .git -maxdepth 2 -type d -prune -exec rm -rf {} +

FROM ${PYTHON}
RUN apt-get update && apt-get install -y --no-install-recommends tini curl ca-certificates libpq5 postgresql-client procps \
    && rm -rf /var/lib/apt/lists/* && useradd -u 10001 -m grepx && mkdir /data && chown grepx /data
ARG PRODUCT
ARG VERSION=dev
COPY --from=build --chown=grepx:grepx /opt/grepx /opt/grepx
RUN chmod +x /opt/grepx/grepx-platform/deploy/image/entrypoint.sh
ENV GREPX_WS=/opt/grepx/${PRODUCT} GREPX_VERSION=${VERSION} DATA_DIR=/data PYTHONUNBUFFERED=1
LABEL org.opencontainers.image.vendor="GrepX" org.opencontainers.image.version="${VERSION}" sg.grepx.product="${PRODUCT}"
USER grepx
VOLUME /data
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=15s --timeout=5s --start-period=180s --retries=4 CMD curl -fsS "http://127.0.0.1:${APP_PORT:-80}/health" || exit 1
ENTRYPOINT ["tini", "--", "/opt/grepx/grepx-platform/deploy/image/entrypoint.sh"]
