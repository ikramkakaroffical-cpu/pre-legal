# Pre-Legal: one container running FastAPI, which serves the API and the static frontend.
# Build from the repo root: docker build -t pre-legal .

# ---- Stage 1: build the frontend into plain files (frontend/out) ----
FROM node:24-slim AS frontend
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# page.tsx reads ../templates at build time.
COPY templates/ ../templates/
# next/font/google downloads the fonts here, so this step needs internet access.
RUN npm run build

# ---- Stage 2: Python runtime ----
FROM python:3.14-slim
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1
WORKDIR /app/backend
COPY backend/pyproject.toml backend/uv.lock backend/.python-version ./
RUN uv sync --frozen --no-dev --no-install-project
COPY backend/app ./app
COPY --from=frontend /build/frontend/out /app/static
# What to ask for each document type (shared with the frontend build).
COPY templates/document-specs.json /app/templates/document-specs.json

# Run as a normal user. The database folder must be writable by it.
RUN useradd --system --create-home app && mkdir -p /app/data && chown -R app /app/data
USER app

# Secrets such as CLAUDE_API_KEY are passed at run time (--env-file .env), never baked in.
ENV PATH="/app/backend/.venv/bin:$PATH" \
    PRELEGAL_STATIC_DIR=/app/static \
    PRELEGAL_SPECS_PATH=/app/templates/document-specs.json \
    PRELEGAL_DB_PATH=/app/data/pre-legal.db
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --retries=5 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health')"]
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
