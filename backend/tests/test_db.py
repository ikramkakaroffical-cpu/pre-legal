import sqlite3
from contextlib import closing

import pytest
from fastapi.testclient import TestClient

from app.db import connect, init_db
from app.main import create_app


def columns(db_path):
    with closing(connect(db_path)) as conn:
        return [row["name"] for row in conn.execute("PRAGMA table_info(users)")]


def add_user(db_path, email):
    with closing(connect(db_path)) as conn, conn:
        conn.execute("INSERT INTO users (email, password_hash) VALUES (?, 'x')", (email,))


def count_users(db_path):
    with closing(connect(db_path)) as conn:
        return conn.execute("SELECT count(*) FROM users").fetchone()[0]


def test_init_db_creates_users_table(tmp_path):
    db = tmp_path / "nested" / "app.db"
    init_db(db)
    assert columns(db) == ["id", "email", "password_hash", "created_at"]


def test_init_db_starts_from_scratch(tmp_path):
    db = tmp_path / "app.db"
    init_db(db)
    add_user(db, "jane@example.com")
    assert count_users(db) == 1
    init_db(db)
    assert count_users(db) == 0


def test_created_at_is_filled_in(tmp_path):
    db = tmp_path / "app.db"
    init_db(db)
    add_user(db, "jane@example.com")
    with closing(connect(db)) as conn:
        created = conn.execute("SELECT created_at FROM users").fetchone()[0]
    assert created.endswith("Z") and "T" in created


def test_email_is_unique_ignoring_case(tmp_path):
    db = tmp_path / "app.db"
    init_db(db)
    add_user(db, "Jane@Example.com")
    with pytest.raises(sqlite3.IntegrityError):
        add_user(db, "jane@example.com")


def test_app_startup_builds_a_fresh_database(settings):
    with TestClient(create_app(settings)):
        assert settings.db_path.exists()
        add_user(settings.db_path, "jane@example.com")
    # A restart (like a new container) wipes the old data.
    with TestClient(create_app(settings)):
        assert count_users(settings.db_path) == 0
