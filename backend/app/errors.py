"""Turns AI failures into clear HTTP errors. Raw SDK messages never reach the browser."""

import logging

import anthropic
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.llm import LLMBadOutput, LLMRefusal

logger = logging.getLogger(__name__)


def _error(status: int, detail: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"detail": detail})


def _status_for(exc: Exception) -> tuple[int, str]:
    # Order matters: APITimeoutError is a kind of APIConnectionError,
    # and the specific status errors are kinds of APIStatusError.
    if isinstance(exc, LLMRefusal):
        return 502, "The assistant couldn't help with that message. Try rewording it."
    if isinstance(exc, LLMBadOutput):
        return 502, "The assistant's answer couldn't be understood. Please try again."
    if isinstance(exc, anthropic.APITimeoutError):
        return 504, "The assistant took too long to answer. Please try again."
    if isinstance(exc, anthropic.APIConnectionError):
        return 502, "Couldn't reach the assistant. Please try again."
    if isinstance(exc, anthropic.RateLimitError):
        return 429, "The assistant is busy right now. Please try again in a moment."
    if isinstance(exc, (anthropic.AuthenticationError, anthropic.PermissionDeniedError)):
        logger.error("Claude rejected the API key (%s). Check CLAUDE_API_KEY.", type(exc).__name__)
        return 503, "The AI assistant isn't set up correctly. Check CLAUDE_API_KEY."
    if isinstance(exc, anthropic.APIStatusError) and exc.status_code >= 500:
        return 503, "The assistant is temporarily unavailable. Please try again soon."
    return 502, "The assistant ran into a problem. Please try again."


def register_error_handlers(app: FastAPI) -> None:
    async def handle(_: Request, exc: Exception) -> JSONResponse:
        status, detail = _status_for(exc)
        # Log the kind of failure only: messages may contain confidential deal details.
        logger.warning("AI request failed: %s -> %d", type(exc).__name__, status)
        return _error(status, detail)

    for exc_type in (anthropic.APIError, LLMRefusal, LLMBadOutput):
        app.add_exception_handler(exc_type, handle)
