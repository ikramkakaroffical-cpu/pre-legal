"""The conversation part of every chat request, shared by all document chats."""

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, model_validator


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ConversationRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=60)
    today: date | None = None  # the user's local date; the server's date is the fallback

    @model_validator(mode="after")
    def _starts_and_ends_with_user(self) -> "ConversationRequest":
        # Claude needs the conversation to start with the user, and we answer the last user message.
        if self.messages[0].role != "user" or self.messages[-1].role != "user":
            raise ValueError("messages must start and end with a user message")
        return self

    def api_messages(self) -> list[dict]:
        return [message.model_dump() for message in self.messages]
