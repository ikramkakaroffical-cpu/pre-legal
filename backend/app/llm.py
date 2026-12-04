"""The Claude client, shared by every AI feature."""

from functools import cache

from anthropic import Anthropic
from fastapi import HTTPException, Request
from pydantic import BaseModel, ValidationError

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


def ask_structured[T: BaseModel](
    client: Anthropic, *, system: str, messages: list[dict], output_format: type[T]
) -> T:
    """One Claude call whose answer must match `output_format` (structured outputs).

    Raises LLMRefusal if Claude declines, LLMBadOutput if the answer can't be read.
    """
    try:
        response = client.beta.messages.parse(
            model=MODEL,
            max_tokens=4096,
            system=system,
            messages=messages,
            output_format=output_format,
            output_config={"effort": "medium"},
            # The beta endpoint (vs. the skill's client.messages.parse) is only for this: if Claude
            # declines on safety grounds, the API retries on a fallback model in the same call.
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
    except ValidationError:
        # The SDK checks the reply against output_format inside parse(). Text that isn't valid
        # JSON for it (a reply cut off by max_tokens, or a plain-text refusal) fails there, before
        # we can look at stop_reason. `from None` keeps the model's text out of error logs.
        raise LLMBadOutput() from None
    # Check for a refusal before reading the answer: a refused reply has no usable output.
    if response.stop_reason == "refusal":
        raise LLMRefusal()
    if response.parsed_output is None:  # the reply had no text block at all
        raise LLMBadOutput()
    return response.parsed_output
