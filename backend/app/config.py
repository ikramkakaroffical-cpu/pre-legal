"""App settings, read from environment variables with local-dev defaults."""

import os
from dataclasses import dataclass
from functools import cache
from pathlib import Path

from dotenv import load_dotenv

# backend/app/config.py -> the repo root, where .env lives.
ROOT_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


@dataclass(frozen=True)
class Settings:
    db_path: Path
    static_dir: Path
    claude_api_key: str | None = None


@cache
def get_settings() -> Settings:
    # Local dev: read the repo-root .env. In Docker the file isn't there and the variables
    # come from --env-file instead. Real environment variables always win.
    load_dotenv(ROOT_ENV_FILE, override=False)
    # Defaults suit `uv run uvicorn app.main:app` from backend/ after `npm run build`
    # in frontend/. The Docker image sets both paths.
    return Settings(
        db_path=Path(os.environ.get("PRELEGAL_DB_PATH", "data/pre-legal.db")),
        static_dir=Path(os.environ.get("PRELEGAL_STATIC_DIR", "../frontend/out")),
        claude_api_key=os.environ.get("CLAUDE_API_KEY") or None,
    )
