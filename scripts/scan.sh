#!/bin/sh
# Scan a built image for CRITICAL vulnerabilities (constitution Principle IV, research.md R6).
#
#   pnpm scan [image]        default image: santa-observer-web:latest
#
# Trivy is pinned by digest, never by tag: Trivy release tags were compromised in March 2026
# (GHSA-69fq-xp46-6x23). The image is passed as a tarball, so the scanner gets no Docker socket.
set -eu

IMAGE="${1:-santa-observer-web:latest}"
# aquasec/trivy:0.77.0 (same digest on docker.io and ghcr.io, verified 2026-12-05)
TRIVY="aquasec/trivy@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36"

# Accepted residual: Trivy downloads its vulnerability DB at run time; the DB is data (not code)
# and the scanner itself is digest-pinned (research.md R6).
WORKDIR="$(mktemp -d)"
trap 'rm -rf "$WORKDIR"' EXIT

echo "Saving $IMAGE ..."
docker save "$IMAGE" -o "$WORKDIR/image.tar"

echo "Scanning $IMAGE for CRITICAL vulnerabilities ..."
docker run --rm \
  -v "$WORKDIR:/scan:ro" \
  -v santa-observer-trivy-cache:/root/.cache/trivy \
  "$TRIVY" image --input /scan/image.tar --severity CRITICAL --exit-code 1 --no-progress
