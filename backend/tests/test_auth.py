"""Sign up, sign in, sign out and sessions."""

from contextlib import closing

import pytest

from app.auth import SESSION_COOKIE, hash_password, verify_password
from app.db import connect
from tests.conftest import sign_up


def test_passwords_are_salted_hashes_that_verify():
    stored = hash_password("correct horse")
    assert stored.startswith("scrypt$") and "correct horse" not in stored
    assert hash_password("correct horse") != stored  # a fresh salt every time
    assert verify_password("correct horse", stored)
    assert not verify_password("wrong horse", stored)
    assert not verify_password("correct horse", "garbage")


def test_sign_up_creates_an_account_and_signs_in(client, settings):
    response = client.post("/api/auth/signup", json={"email": " Jane@Acme.com ", "password": "correct horse"})
    assert response.status_code == 201
    assert response.json() == {"email": "jane@acme.com"}
    cookie = response.headers["set-cookie"]
    assert SESSION_COOKIE in cookie and "HttpOnly" in cookie and "samesite=lax" in cookie.lower()
    assert client.get("/api/auth/me").json() == {"email": "jane@acme.com"}

    with closing(connect(settings.db_path)) as conn:
        stored = conn.execute("SELECT password_hash FROM users").fetchone()[0]
    assert "correct horse" not in stored


@pytest.mark.parametrize(
    ("email", "password", "message"),
    [
        ("not-an-email", "correct horse", "Enter a valid email address."),
        ("jane@acme.com", "short", "Use a password of at least 8 characters."),
    ],
)
def test_sign_up_checks_the_email_and_password(client, email, password, message):
    response = client.post("/api/auth/signup", json={"email": email, "password": password})
    assert response.status_code == 422
    assert response.json()["detail"] == message


def test_an_email_can_only_be_registered_once(client):
    sign_up(client, "jane@acme.com")
    response = client.post("/api/auth/signup", json={"email": "JANE@acme.com", "password": "another one"})
    assert response.status_code == 409
    assert "already exists" in response.json()["detail"]


def test_sign_in_with_the_right_password_only(client):
    sign_up(client, "jane@acme.com", "correct horse")
    client.cookies.clear()  # like coming back later in a new browser

    wrong = client.post("/api/auth/signin", json={"email": "jane@acme.com", "password": "wrong horse"})
    unknown = client.post("/api/auth/signin", json={"email": "nobody@acme.com", "password": "correct horse"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json()["detail"] == unknown.json()["detail"]  # doesn't reveal which emails exist
    assert client.get("/api/auth/me").status_code == 401

    right = client.post("/api/auth/signin", json={"email": "Jane@Acme.com", "password": "correct horse"})
    assert right.status_code == 200
    assert client.get("/api/auth/me").json() == {"email": "jane@acme.com"}


def test_sign_out_ends_the_session(signed_in):
    assert signed_in.post("/api/auth/signout").status_code == 204
    assert signed_in.get("/api/auth/me").status_code == 401


def test_a_made_up_session_token_is_rejected(client):
    client.cookies.set(SESSION_COOKIE, "made-up")
    assert client.get("/api/auth/me").status_code == 401


def test_sign_in_takes_the_same_hashing_work_for_unknown_emails(client, monkeypatch):
    from app.api import auth as auth_api

    checked = []
    real = auth_api.verify_password
    monkeypatch.setattr(auth_api, "verify_password", lambda pw, stored: checked.append(stored) or real(pw, stored))
    client.post("/api/auth/signin", json={"email": "nobody@acme.com", "password": "correct horse"})
    assert checked and checked[0].startswith("scrypt$")
