"""A signed-in user's saved documents ("My documents"). Each user only ever sees their own.

The frontend saves the whole screen (document type, details, chat) as `state` after every
answer, so a draft reopens exactly where it was left. The server stores it as is.
"""
# ruff: noqa: N815

import json
import sqlite3
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field, field_validator

from app.auth import User, current_user
from app.db import get_db

router = APIRouter(prefix="/drafts")

MAX_STATE_BYTES = 500_000


class DraftIn(BaseModel):
    documentType: str = Field(min_length=1, max_length=100)
    title: str = Field(min_length=1, max_length=200)
    state: dict[str, Any]

    @field_validator("state")
    @classmethod
    def _not_too_big(cls, value: dict[str, Any]) -> dict[str, Any]:
        if len(json.dumps(value)) > MAX_STATE_BYTES:
            raise ValueError("This document is too large to save.")
        return value


class DraftSummary(BaseModel):
    id: int
    documentType: str
    title: str
    updatedAt: str


class Draft(DraftSummary):
    state: dict[str, Any]


def _summary(row: sqlite3.Row) -> DraftSummary:
    return DraftSummary(id=row["id"], documentType=row["document_type"], title=row["title"], updatedAt=row["updated_at"])


def _own_row(conn: sqlite3.Connection, user: User, draft_id: int) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM drafts WHERE id = ? AND user_id = ?", (draft_id, user.id)).fetchone()
    if row is None:  # also when it belongs to someone else: never reveal that it exists
        raise HTTPException(404, "That document wasn't found.")
    return row


@router.get("")
def list_drafts(user: User = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)) -> list[DraftSummary]:
    rows = conn.execute(
        "SELECT id, document_type, title, updated_at FROM drafts WHERE user_id = ? ORDER BY updated_at DESC, id DESC",
        (user.id,),
    ).fetchall()
    return [_summary(row) for row in rows]


@router.post("", status_code=201)
def create_draft(
    draft: DraftIn, user: User = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)
) -> DraftSummary:
    cursor = conn.execute(
        "INSERT INTO drafts (user_id, document_type, title, state) VALUES (?, ?, ?, ?)",
        (user.id, draft.documentType, draft.title, json.dumps(draft.state)),
    )
    conn.commit()  # before the response goes out, so "Saved" is only shown once it really is
    return _summary(_own_row(conn, user, cursor.lastrowid))


@router.get("/{draft_id}")
def get_draft(draft_id: int, user: User = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)) -> Draft:
    row = _own_row(conn, user, draft_id)
    return Draft(**_summary(row).model_dump(), state=json.loads(row["state"]))


@router.put("/{draft_id}")
def update_draft(
    draft_id: int, draft: DraftIn, user: User = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)
) -> DraftSummary:
    _own_row(conn, user, draft_id)
    conn.execute(
        "UPDATE drafts SET document_type = ?, title = ?, state = ?,"
        " updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
        (draft.documentType, draft.title, json.dumps(draft.state), draft_id),
    )
    conn.commit()
    return _summary(_own_row(conn, user, draft_id))


@router.delete("/{draft_id}", status_code=204)
def delete_draft(draft_id: int, user: User = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)) -> Response:
    _own_row(conn, user, draft_id)
    conn.execute("DELETE FROM drafts WHERE id = ?", (draft_id,))
    conn.commit()
    return Response(status_code=204)
