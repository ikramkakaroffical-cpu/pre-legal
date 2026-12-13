from datetime import date
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from app.documents.mutual_nda.schemas import DEFAULT_PURPOSE, NdaFields, NdaTurn
from app.llm import MODEL
from tests.helpers import party_patch, turn


def body(messages=None, fields=None, **extra) -> dict:
    return {
        "messages": messages or [{"role": "user", "content": "Acme and Globex want to share roadmaps."}],
        "fields": fields or NdaFields().model_dump(),
        **extra,
    }


def test_returns_reply_and_merged_fields(client, fake_llm):
    fake_llm.turn = turn(
        reply="Got it. Who signs for Acme?",
        purpose="Sharing product roadmaps.",
        party1=party_patch(company="Acme, Inc."),
        party2=party_patch(company="Globex"),
    )
    response = client.post("/api/chat", json=body())

    assert response.status_code == 200
    data = response.json()
    assert data["reply"] == "Got it. Who signs for Acme?"
    assert data["fields"]["purpose"] == "Sharing product roadmaps."
    assert data["fields"]["party1"]["company"] == "Acme, Inc."
    assert data["fields"]["party2"]["company"] == "Globex"
    assert data["fields"]["governingLaw"] == ""  # untouched
    assert sorted(data["updated"]) == ["party1.company", "party2.company", "purpose"]
    assert sorted(data["confirmed"]) == ["party1.company", "party2.company", "purpose"]


def test_calls_claude_the_right_way(client, fake_llm):
    fake_llm.turn = turn()
    messages = [
        {"role": "user", "content": "Hi"},
        {"role": "assistant", "content": "Who are the parties?"},
        {"role": "user", "content": "Acme and Globex"},
    ]
    client.post("/api/chat", json=body(messages=messages, today="2026-12-07"))

    [call] = fake_llm.calls
    assert call["model"] == MODEL == "claude-opus-5-5"
    assert call["output_format"] is NdaTurn
    assert call["messages"] == messages
    assert "Monday, December 7, 2026" in call["system"]
    assert DEFAULT_PURPOSE in call["system"]  # current fields are included
    assert call["fallbacks"] == "default"


def test_uses_the_server_date_when_none_is_sent(client, fake_llm):
    fake_llm.turn = turn()
    client.post("/api/chat", json=body())
    assert date.today().isoformat() in fake_llm.calls[0]["system"]


def test_refusal_is_an_error_and_its_output_is_not_read(client, fake_llm):
    class Refused:
        stop_reason = "refusal"

        @property
        def parsed_output(self):
            raise AssertionError("must check stop_reason before reading parsed_output")

    fake_llm.parse = lambda **kwargs: Refused()
    response = client.post("/api/chat", json=body())
    assert response.status_code == 502
    assert "couldn't help" in response.json()["detail"]


def test_missing_output_is_an_error(client, fake_llm):
    fake_llm.parse = lambda **kwargs: SimpleNamespace(stop_reason="max_tokens", parsed_output=None)
    response = client.post("/api/chat", json=body())
    assert response.status_code == 502
    assert "couldn't be understood" in response.json()["detail"]


@pytest.mark.parametrize(
    "model_text",
    ["Sorry, I can't help with that.", '{"reply": "Got it. Who signs for', ""],
    ids=["plain-text-refusal", "cut-off-json", "empty"],
)
def test_unreadable_output_is_a_clear_error_without_leaking_it(client, fake_llm, model_text):
    # The real SDK raises pydantic's ValidationError inside parse() for text that isn't NdaTurn JSON.
    with pytest.raises(ValidationError) as caught:
        NdaTurn.model_validate_json(model_text)
    fake_llm.raises = caught.value

    response = client.post("/api/chat", json=body())
    assert response.status_code == 502
    assert response.json() == {"detail": "The assistant's answer couldn't be understood. Please try again."}


def test_without_an_api_key_the_chat_explains_what_is_missing(signed_in):
    response = signed_in.post("/api/chat", json=body())
    assert response.status_code == 503
    assert "CLAUDE_API_KEY" in response.json()["detail"]


@pytest.mark.parametrize("path", ["/api/chat", "/api/select", "/api/documents/pilot-agreement/chat"])
def test_the_chat_is_only_for_signed_in_users(client, path):
    response = client.post(path, json=body())
    assert response.status_code == 401
    assert response.json()["detail"] == "Please sign in to continue."


@pytest.mark.parametrize(
    "bad_body",
    [
        body(messages=[]) | {"messages": []},
        body(messages=[{"role": "assistant", "content": "Hi"}, {"role": "user", "content": "Hi"}]),
        body(messages=[{"role": "user", "content": "Hi"}, {"role": "assistant", "content": "Hi"}]),
        body(messages=[{"role": "system", "content": "Hi"}]),
        body(messages=[{"role": "user", "content": ""}]),
        body(messages=[{"role": "user", "content": "x" * 4001}]),
        body(fields=NdaFields().model_dump() | {"mndaTermYears": 100}),
        body(fields=NdaFields().model_dump() | {"effectiveDate": "12/01/2026"}),
        body(today="tomorrow"),
    ],
    ids=[
        "no-messages",
        "starts-with-assistant",
        "ends-with-assistant",
        "unknown-role",
        "empty-message",
        "too-long",
        "years-out-of-range",
        "bad-date",
        "bad-today",
    ],
)
def test_rejects_bad_requests(client, fake_llm, bad_body):
    fake_llm.turn = turn()
    assert client.post("/api/chat", json=bad_body).status_code == 422
    assert fake_llm.calls == []
