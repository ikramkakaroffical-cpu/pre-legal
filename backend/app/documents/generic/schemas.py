"""Data shapes for the shared chat used by every document except the Mutual NDA.

A document's details are plain text, keyed by the ids in templates/document-specs.json:
`values` holds the Cover Page fields, `parties` each party's company, signer and address.
"""

from functools import cache
from typing import Annotated, Literal

from pydantic import BaseModel, Field, create_model

from app.documents.conversation import ConversationRequest
from app.documents.mutual_nda.schemas import Party

MAX_VALUE_LENGTH = 5000


class DocumentFields(BaseModel):
    values: dict[str, Annotated[str, Field(max_length=MAX_VALUE_LENGTH)]] = Field(default_factory=dict)
    parties: dict[str, Party] = Field(default_factory=dict)


class DocumentChatRequest(ConversationRequest):
    fields: DocumentFields = Field(default_factory=DocumentFields)


class DocumentChatResponse(BaseModel):
    reply: str
    fields: DocumentFields
    updated: list[str]  # keys whose value changed this turn, e.g. ["provider.company", "pilotPeriod"]
    confirmed: list[str]  # keys set or confirmed this turn, including unchanged accepted defaults


@cache
def turn_model(keys: tuple[str, ...]) -> type[BaseModel]:
    """What Claude returns each turn (structured output). `key` is limited to this document's
    keys, so Claude can't invent fields."""
    update = create_model(
        "FieldUpdate",
        key=(
            Literal[keys],  # type: ignore[valid-type]
            Field(description="Which detail to set: a field key, or '<party>.<detail>'"),
        ),
        value=(str, Field(description="The value, in plain text; '' to clear it")),
    )
    return create_model(
        "DocumentTurn",
        reply=(str, Field(description="Your next message to the user, in plain text")),
        updates=(
            list[update],  # type: ignore[valid-type]
            Field(description="Only the details the user gave or confirmed in their latest message"),
        ),
    )
