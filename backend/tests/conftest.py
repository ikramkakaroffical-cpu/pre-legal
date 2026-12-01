from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


@pytest.fixture
def static_dir(tmp_path: Path) -> Path:
    """A tiny stand-in for the Next.js static export (frontend/out)."""
    out = tmp_path / "out"
    (out / "login").mkdir(parents=True)
    (out / "_next").mkdir()
    (out / "index.html").write_text("<p>home page</p>")
    (out / "login" / "index.html").write_text("<p>login page</p>")
    (out / "404.html").write_text("<p>not found page</p>")
    (out / "_next" / "app.js").write_text("console.log('hi')")
    return out


@pytest.fixture
def settings(tmp_path: Path, static_dir: Path) -> Settings:
    return Settings(db_path=tmp_path / "data" / "test.db", static_dir=static_dir)


@pytest.fixture
def client(settings: Settings):
    # The `with` block runs the app's startup (lifespan), which builds the database.
    with TestClient(create_app(settings)) as c:
        yield c
