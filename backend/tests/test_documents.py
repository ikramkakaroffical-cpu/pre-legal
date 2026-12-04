"""The document catalog, the "which document?" chat, and the shared chat for every other document."""

import json
from datetime import date
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from app.config import DEFAULT_SPECS_PATH, REPO_ROOT
from app.documents import selector
from app.documents.catalog import MUTUAL_NDA, load_catalog
from app.documents.generic.merge import apply_updates, keep_known
from app.documents.generic.prompt import build_system_prompt
from app.documents.generic.schemas import DocumentFields, turn_model
from app.documents.mutual_nda.schemas import Party

CATALOG = load_catalog(DEFAULT_SPECS_PATH)
PILOT = CATALOG["pilot-agreement"]


def update(key: str, value: str):
    return SimpleNamespace(key=key, value=value)


def chat_body(text="Acme, Inc.", fields=None):
    return {"messages": [{"role": "user", "content": text}], "fields": fields or {}}


# ---- The catalog ----


def test_every_template_except_the_nda_cover_page_can_be_drafted():
    index = json.loads((REPO_ROOT / "templates" / "templates.json").read_text(encoding="utf-8"))
    expected = {t["id"] for t in index["templates"]} - {"mutual-nda-cover-page"}
    assert set(CATALOG) == expected


@pytest.mark.parametrize("doc", [d for d in CATALOG.values() if d.id != MUTUAL_NDA], ids=lambda d: d.id)
def test_each_document_spec_is_complete(doc):
    assert (REPO_ROOT / "templates" / doc.file).is_file()
    assert len(doc.parties) == 2
    assert doc.fields, "needs at least one Cover Page field"
    assert len(doc.keys) == len(set(doc.keys)), "keys must be unique"
    assert all(step.fields for step in doc.steps)


# ---- Choosing a document: /api/select ----


def test_select_returns_the_reply_and_chosen_document(client, fake_llm):
    fake_llm.turn = SimpleNamespace(reply=" Great, let's draft your Pilot Agreement. ", documentId="pilot-agreement")
    response = client.post("/api/select", json={"messages": [{"role": "user", "content": "A pilot please"}]})

    assert response.status_code == 200
    assert response.json() == {"reply": "Great, let's draft your Pilot Agreement.", "documentId": "pilot-agreement"}
    system = fake_llm.calls[0]["system"]
    assert "can't draft that yet" in system  # unsupported documents: say so and suggest the closest
    for doc in CATALOG.values():
        assert doc.name in system


def test_select_can_return_no_document_yet(client, fake_llm):
    fake_llm.turn = SimpleNamespace(
        reply="Pre-Legal can't draft employment contracts yet. Would a PSA work?", documentId=None
    )
    response = client.post("/api/select", json={"messages": [{"role": "user", "content": "Employment contract"}]})
    assert response.json()["documentId"] is None


def test_claude_can_only_choose_a_real_document():
    model = selector._turn_model(tuple(CATALOG))
    assert model(reply="ok", documentId="pilot-agreement").documentId == "pilot-agreement"
    with pytest.raises(ValidationError):
        model(reply="ok", documentId="employment-contract")


# ---- The shared document chat: /api/documents/{id}/chat ----


def test_document_chat_fills_in_details(client, fake_llm):
    fake_llm.turn = SimpleNamespace(
        reply="Got it. Who signs for Acme?",
        updates=[update("provider.company", " Acme, Inc. "), update("pilotPeriod", "30 days from the Effective Date")],
    )
    fields = {"values": {"pilotPeriod": "30 days from the Effective Date"}}
    response = client.post("/api/documents/pilot-agreement/chat", json=chat_body(fields=fields))

    assert response.status_code == 200
    data = response.json()
    assert data["reply"] == "Got it. Who signs for Acme?"
    assert data["fields"]["parties"]["provider"]["company"] == "Acme, Inc."
    assert data["updated"] == ["provider.company"]  # the pilot period was already that value
    assert data["confirmed"] == ["provider.company", "pilotPeriod"]

    call = fake_llm.calls[0]
    assert call["model"] == "claude-opus-5-5"
    assert "Pilot Agreement" in call["system"]


def test_document_chat_drops_details_the_document_does_not_have(client, fake_llm):
    fake_llm.turn = SimpleNamespace(reply="Thanks.", updates=[])
    fields = {"values": {"pilotPeriod": "30 days", "subscriptionPeriod": "1 year"}, "parties": {"landlord": {}}}
    data = client.post("/api/documents/pilot-agreement/chat", json=chat_body(fields=fields)).json()
    assert data["fields"]["values"] == {"pilotPeriod": "30 days"}
    assert data["fields"]["parties"] == {}


@pytest.mark.parametrize("document_id", ["employment-contract", MUTUAL_NDA])
def test_unknown_documents_and_the_nda_are_not_served_here(client, fake_llm, document_id):
    response = client.post(f"/api/documents/{document_id}/chat", json=chat_body())
    assert response.status_code == 404
    assert fake_llm.calls == []


def test_document_chat_rejects_a_conversation_that_does_not_end_with_the_user(client, fake_llm):
    body = {"messages": [{"role": "user", "content": "Hi"}, {"role": "assistant", "content": "Hello"}]}
    assert client.post("/api/documents/pilot-agreement/chat", json=body).status_code == 422


def test_claude_can_only_use_the_documents_own_keys():
    model = turn_model(tuple(PILOT.keys))
    model(reply="ok", updates=[{"key": "customer.title", "value": "CTO"}])
    with pytest.raises(ValidationError):
        model(reply="ok", updates=[{"key": "subscriptionPeriod", "value": "1 year"}])


# ---- Merging and the prompt ----


def test_merge_skips_unknown_keys_and_values_that_are_too_long():
    fields, updated, confirmed = apply_updates(
        PILOT,
        DocumentFields(),
        [update("landlord.company", "X"), update("customer.name", "J" * 301), update("product", "Acme Analytics")],
    )
    assert fields.values == {"product": "Acme Analytics"}
    assert fields.parties.get("customer", Party()).name == ""
    assert updated == confirmed == ["product"]


def test_keep_known_keeps_only_this_documents_fields():
    fields = DocumentFields(values={"product": "A", "fees": "None", "rent": "$5"}, parties={"customer": Party(company="B")})
    assert keep_known(PILOT, fields).values == {"product": "A", "fees": "None"}


def test_prompt_lists_parties_then_fields_in_order_with_examples_and_defaults():
    prompt = build_system_prompt(PILOT, date(2026, 12, 7), DocumentFields())
    assert "exactly one question per message" in prompt
    assert "Monday, December 7, 2026 (2026-12-07)" in prompt
    order = ["provider.company", "provider.noticeAddress", "customer.company", "product:", "pilotPeriod:", "chosenCourts:"]
    positions = [prompt.index(key) for key in order]
    assert positions == sorted(positions)
    assert "Default: 30 days from the Effective Date." in prompt
    assert 'Start over' in prompt
