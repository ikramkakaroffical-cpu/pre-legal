from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def test_home_page_is_served(client):
    response = client.get("/")
    assert response.status_code == 200
    assert "home page" in response.text


def test_login_page_is_served(client):
    response = client.get("/login/")
    assert response.status_code == 200
    assert "login page" in response.text


def test_login_without_slash_redirects(client):
    response = client.get("/login", follow_redirects=False)
    assert response.status_code in (307, 308)
    assert response.headers["location"].endswith("/login/")
    assert "login page" in client.get("/login").text


def test_build_assets_are_served(client):
    response = client.get("/_next/app.js")
    assert response.status_code == 200
    assert "console.log" in response.text


def test_unknown_page_uses_404_page(client):
    response = client.get("/no-such-page")
    assert response.status_code == 404
    assert "not found page" in response.text


def test_api_still_wins_over_static_files(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_app_runs_without_a_frontend_build(tmp_path):
    settings = Settings(db_path=tmp_path / "t.db", static_dir=tmp_path / "missing")
    with TestClient(create_app(settings)) as c:
        assert c.get("/api/health").status_code == 200
        assert c.get("/").status_code == 404
