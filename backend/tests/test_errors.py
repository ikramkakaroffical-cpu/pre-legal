import anthropic
import httpx
import pytest

from app.documents.mutual_nda.schemas import NdaFields

REQUEST = httpx.Request("POST", "https://api.anthropic.com/v1/messages")
SECRET_TEXT = "internal detail that must not leak"


def status_error(cls, status: int):
    return cls(SECRET_TEXT, response=httpx.Response(status, request=REQUEST), body=None)


@pytest.mark.parametrize(
    ("error", "status", "words"),
    [
        (anthropic.APITimeoutError(request=REQUEST), 504, "took too long"),
        (anthropic.APIConnectionError(message=SECRET_TEXT, request=REQUEST), 502, "Couldn't reach"),
        (status_error(anthropic.RateLimitError, 429), 429, "busy"),
        (status_error(anthropic.AuthenticationError, 401), 503, "CLAUDE_API_KEY"),
        (status_error(anthropic.PermissionDeniedError, 403), 503, "CLAUDE_API_KEY"),
        (status_error(anthropic.InternalServerError, 500), 503, "temporarily unavailable"),
        (status_error(anthropic.BadRequestError, 400), 502, "ran into a problem"),
    ],
    ids=["timeout", "connection", "rate-limit", "bad-key", "no-permission", "server-error", "bad-request"],
)
def test_ai_failures_become_clear_messages(client, fake_llm, error, status, words):
    fake_llm.raises = error
    response = client.post(
        "/api/chat",
        json={"messages": [{"role": "user", "content": "Hi"}], "fields": NdaFields().model_dump()},
    )
    assert response.status_code == status
    detail = response.json()["detail"]
    assert words in detail
    assert SECRET_TEXT not in detail
