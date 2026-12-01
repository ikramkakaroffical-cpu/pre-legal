#!/usr/bin/env bash
# Stop Pre-Legal. Removing the container also discards its temporary database.
set -euo pipefail
docker rm -f pre-legal >/dev/null 2>&1 || true
echo "Pre-Legal stopped."
