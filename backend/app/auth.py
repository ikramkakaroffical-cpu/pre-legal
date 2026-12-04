"""Accounts: password hashing, sessions and the "who is signed in?" dependency.

Passwords are hashed with scrypt (Python's standard library), each with its own random salt.
A session is a random token stored in the sessions table and sent to the browser as an
HttpOnly cookie, so page scripts can never read it.
"""

import hashlib
import hmac
import secrets
import sqlite3
from dataclasses import dataclass

from fastapi import Depends, HTTPException, Request, Response

from app.db import get_db

SESSION_COOKIE = "prelegal_session"
SESSION_MAX_AGE = 60 * 60 * 24 * 30  # 30 days; the database resets on restart anyway

_SCRYPT = {"n": 2**14, "r": 8, "p": 1}


@dataclass(frozen=True)
class User:
    id: int
    email: str


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, **_SCRYPT)
    return f"scrypt${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, salt_hex, digest_hex = stored.split("$")
    except ValueError:
        return False
    if scheme != "scrypt":
        return False
    digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt_hex), **_SCRYPT)
    return hmac.compare_digest(digest.hex(), digest_hex)


def start_session(conn: sqlite3.Connection, response: Response, request: Request, user_id: int) -> None:
    token = secrets.token_urlsafe(32)
    conn.execute("INSERT INTO sessions (token, user_id) VALUES (?, ?)", (token, user_id))
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_MAX_AGE,
        httponly=True,
        samesite="lax",
        secure=request.url.scheme == "https",
        path="/",
    )


def end_session(conn: sqlite3.Connection, response: Response, request: Request) -> None:
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
    response.delete_cookie(SESSION_COOKIE, path="/")


def current_user(request: Request, conn: sqlite3.Connection = Depends(get_db)) -> User:
    """FastAPI dependency: the signed-in user, or 401 if there is no valid session."""
    token = request.cookies.get(SESSION_COOKIE)
    row = None
    if token:
        row = conn.execute(
            "SELECT users.id, users.email FROM sessions JOIN users ON users.id = sessions.user_id"
            " WHERE sessions.token = ?",
            (token,),
        ).fetchone()
    if row is None:
        raise HTTPException(401, "Please sign in to continue.")
    return User(id=row["id"], email=row["email"])
