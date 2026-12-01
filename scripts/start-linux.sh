#!/usr/bin/env bash
# Build and start Pre-Legal in Docker at http://localhost:8000.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f .env ] || { echo "Missing .env in the project root (it needs CLAUDE_API_KEY)." >&2; exit 1; }

docker build -t pre-legal .
docker rm -f pre-legal >/dev/null 2>&1 || true   # a fresh container also means a fresh database
docker run -d --name pre-legal --env-file .env -p 8000:8000 pre-legal >/dev/null

for _ in $(seq 1 30); do
  if curl -fsS http://localhost:8000/api/health >/dev/null 2>&1; then
    echo "Pre-Legal is running at http://localhost:8000"
    exit 0
  fi
  sleep 1
done
echo "Pre-Legal did not start within 30 seconds. See: docker logs pre-legal" >&2
exit 1
