"""Sign up, sign in, sign out, and "who am I?"."""

import re
import sqlite3

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator

from app.auth import (
    User,
    current_user,
    end_session,
    hash_password,
    start_session,
    verify_password,
)
from app.db import get_db

router = APIRouter(prefix="/auth")

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
MIN_PASSWORD_LENGTH = 8
# Checked against when the email is unknown, so a wrong email takes as long as a wrong password.
_DUMMY_HASH = hash_password("not a real password")


class Credentials(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=200)

    @field_validator("email")
    @classmethod
    def _clean_email(cls, value: str) -> str:
        return value.strip().lower()


class Account(BaseModel):
    email: str


@router.post("/signup", status_code=201)
def sign_up(
    credentials: Credentials, request: Request, response: Response, conn: sqlite3.Connection = Depends(get_db)
) -> Account:
    if not _EMAIL.match(credentials.email):
        raise HTTPException(422, "Enter a valid email address.")
    if len(credentials.password) < MIN_PASSWORD_LENGTH:
        raise HTTPException(422, f"Use a password of at least {MIN_PASSWORD_LENGTH} characters.")
    try:
        cursor = conn.execute(
            "INSERT INTO users (email, password_hash) VALUES (?, ?)",
            (credentials.email, hash_password(credentials.password)),
        )
    except sqlite3.IntegrityError:
        raise HTTPException(409, "An account with this email already exists. Sign in instead.") from None
    start_session(conn, response, request, cursor.lastrowid)
    conn.commit()  # before the response goes out, so the very next request sees the session
    return Account(email=credentials.email)


@router.post("/signin")
def sign_in(
    credentials: Credentials, request: Request, response: Response, conn: sqlite3.Connection = Depends(get_db)
) -> Account:
    row = conn.execute("SELECT id, password_hash FROM users WHERE email = ?", (credentials.email,)).fetchone()
    # The same message, and the same hashing work, either way, so neither the reply nor its
    # timing reveals which emails have accounts.
    stored = row["password_hash"] if row else _DUMMY_HASH
    if not verify_password(credentials.password, stored) or row is None:
        raise HTTPException(401, "That email and password don't match. Try again.")
    start_session(conn, response, request, row["id"])
    conn.commit()
    return Account(email=credentials.email)


@router.post("/signout", status_code=204)
def sign_out(request: Request, response: Response, conn: sqlite3.Connection = Depends(get_db)) -> None:
    end_session(conn, response, request)
    conn.commit()


@router.get("/me")
def me(user: User = Depends(current_user)) -> Account:
    return Account(email=user.email)
