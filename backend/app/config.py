"""App settings, read from environment variables with local-dev defaults."""

import os
from dataclasses import dataclass
from functools import cache
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    db_path: Path
    static_dir: Path


@cache
def get_settings() -> Settings:
    # Defaults suit `uv run uvicorn app.main:app` from backend/ after `npm run build`
    # in frontend/. The Docker image sets both variables.
    return Settings(
        db_path=Path(os.environ.get("PRELEGAL_DB_PATH", "data/pre-legal.db")),
        static_dir=Path(os.environ.get("PRELEGAL_STATIC_DIR", "../frontend/out")),
    )
