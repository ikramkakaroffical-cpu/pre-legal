"""The Claude client, shared by every AI feature."""

from functools import cache

from anthropic import Anthropic
from fastapi import HTTPException, Request

MODEL = "claude-opus-5-5"


class LLMRefusal(Exception):
    """Claude declined to answer (stop_reason == "refusal")."""


class LLMBadOutput(Exception):
    """Claude's answer was missing or didn't match the expected structure."""


@cache
def _client_for(api_key: str) -> Anthropic:
    return Anthropic(api_key=api_key, timeout=60.0)


def get_llm_client(request: Request) -> Anthropic:
    """FastAPI dependency. Built on first use, never at import, so the app runs without a key.

    Tests replace it with a fake through app.dependency_overrides.
    """
    api_key = request.app.state.settings.claude_api_key
    if not api_key:
        raise HTTPException(503, "The AI assistant isn't configured. Set CLAUDE_API_KEY in .env.")
    return _client_for(api_key)
