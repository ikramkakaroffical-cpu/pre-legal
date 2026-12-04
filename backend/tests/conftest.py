from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.config import Settings
from app.llm import get_llm_client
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
    # No claude_api_key: tests must never reach the real Claude API.
    return Settings(db_path=tmp_path / "data" / "test.db", static_dir=static_dir)


@pytest.fixture
def app(settings: Settings) -> FastAPI:
    return create_app(settings)


@pytest.fixture
def client(app: FastAPI):
    # The `with` block runs the app's startup (lifespan), which builds the database.
    with TestClient(app) as c:
        yield c


class FakeAnthropic:
    """Stands in for the Anthropic client: records each parse() call and returns a canned answer.

    Set `.turn` to the NdaTurn to return, `.stop_reason` to simulate a refusal,
    or `.raises` to an exception to simulate an API failure.
    """

    def __init__(self):
        self.calls: list[dict] = []
        self.turn = None
        self.stop_reason = "end_turn"
        self.raises: Exception | None = None
        self.beta = SimpleNamespace(messages=self)

    def parse(self, **kwargs):
        self.calls.append(kwargs)
        if self.raises:
            raise self.raises
        return SimpleNamespace(parsed_output=self.turn, stop_reason=self.stop_reason)


def sign_up(client: TestClient, email: str = "jane@acme.com", password: str = "correct horse") -> None:
    """Create an account through the API; the TestClient keeps the session cookie."""
    response = client.post("/api/auth/signup", json={"email": email, "password": password})
    assert response.status_code == 201, response.text


@pytest.fixture
def signed_in(client: TestClient) -> TestClient:
    """The client, signed in as a fresh user."""
    sign_up(client)
    return client


@pytest.fixture
def fake_llm(app: FastAPI, signed_in: TestClient) -> FakeAnthropic:
    """A fake Claude. The chat needs a signed-in user, so this also signs the client in."""
    fake = FakeAnthropic()
    app.dependency_overrides[get_llm_client] = lambda: fake
    return fake
