"""Data shapes for the Mutual NDA chat.

Field names are camelCase to match the frontend's NdaFormData exactly, so the same names
are used by the browser, the API and Claude, with no mapping layer.
"""
# ruff: noqa: N815

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

DEFAULT_PURPOSE = "Evaluating whether to enter into a business relationship with the other party."


# ---- The document state (mirrors NdaFormData in frontend/src/lib/nda.ts) ----


class Party(BaseModel):
    model_config = ConfigDict(validate_assignment=True)

    name: str = Field("", max_length=300)
    title: str = Field("", max_length=300)
    company: str = Field("", max_length=300)
    noticeAddress: str = Field("", max_length=500)


class NdaFields(BaseModel):
    # validate_assignment makes merge.py's setattr calls enforce these rules.
    model_config = ConfigDict(validate_assignment=True)

    purpose: str = Field(DEFAULT_PURPOSE, max_length=1000)
    effectiveDate: str = ""  # "" (not chosen yet) or yyyy-mm-dd
    mndaTerm: Literal["expires", "untilTerminated"] = "expires"
    mndaTermYears: int = Field(1, ge=1, le=99)
    confidentialityTerm: Literal["years", "perpetuity"] = "years"
    confidentialityTermYears: int = Field(1, ge=1, le=99)
    governingLaw: str = Field("", max_length=100)
    jurisdiction: str = Field("", max_length=200)
    modifications: str = Field("", max_length=5000)
    party1: Party = Field(default_factory=Party)
    party2: Party = Field(default_factory=Party)

    @field_validator("effectiveDate")
    @classmethod
    def _iso_date(cls, value: str) -> str:
        if value:
            date.fromisoformat(value)  # raises ValueError for anything but a real yyyy-mm-dd date
            if len(value) != 10:
                raise ValueError("effectiveDate must be yyyy-mm-dd")
        return value


# ---- What Claude returns each turn (structured output) ----
# Deliberately loose: every field is required but may be null, and there are no min/max
# rules. A bad value is dropped by merge.py instead of failing the whole turn.


class PartyPatch(BaseModel):
    name: str | None = Field(description="Signer's full name")
    title: str | None = Field(description="Signer's job title")
    company: str | None = Field(description="Company's legal name")
    noticeAddress: str | None = Field(description="Email or postal address for legal notices")


class NdaPatch(BaseModel):
    purpose: str | None = Field(description="How Confidential Information may be used")
    effectiveDate: str | None = Field(description="Date the NDA starts, as yyyy-mm-dd")
    mndaTerm: Literal["expires", "untilTerminated"] | None = Field(
        description="'expires' after mndaTermYears, or 'untilTerminated'"
    )
    mndaTermYears: int | None = Field(description="Whole years from 1 to 99")
    confidentialityTerm: Literal["years", "perpetuity"] | None = Field(
        description="'years' (confidentialityTermYears) or 'perpetuity'"
    )
    confidentialityTermYears: int | None = Field(description="Whole years from 1 to 99")
    governingLaw: str | None = Field(description="US state name only, without 'State of'")
    jurisdiction: str | None = Field(description="City or county and state, e.g. 'New Castle, DE'")
    modifications: str | None = Field(description="Changes to the Standard Terms; '' for none")
    party1: PartyPatch | None = Field(description="Changes to Party 1")
    party2: PartyPatch | None = Field(description="Changes to Party 2")


class NdaTurn(BaseModel):
    reply: str = Field(description="Your next message to the user, in plain text")
    updates: NdaPatch = Field(description="Only the fields to change this turn; null for the rest")


# ---- HTTP request / response ----


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=60)
    fields: NdaFields
    today: date | None = None  # the user's local date; the server's date is the fallback

    @model_validator(mode="after")
    def _starts_and_ends_with_user(self) -> "ChatRequest":
        # Claude needs the conversation to start with the user, and we answer the last user message.
        if self.messages[0].role != "user" or self.messages[-1].role != "user":
            raise ValueError("messages must start and end with a user message")
        return self


class ChatResponse(BaseModel):
    reply: str
    fields: NdaFields
    updated: list[str]  # which fields changed this turn, e.g. ["purpose", "party1.company"]
    # Which fields were set or confirmed this turn, including accepted defaults that didn't change.
    confirmed: list[str]
