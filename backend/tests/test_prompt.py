from datetime import date

from app.documents.mutual_nda.prompt import build_system_prompt
from app.documents.mutual_nda.schemas import NdaFields, Party


def test_includes_today_in_words_and_iso_form():
    prompt = build_system_prompt(date(2026, 12, 7), NdaFields())
    assert "Monday, December 7, 2026 (2026-12-07)" in prompt


def test_includes_the_current_field_values():
    fields = NdaFields(governingLaw="Delaware", party1=Party(company="Acme, Inc."))
    prompt = build_system_prompt(date(2026, 12, 7), fields)
    assert '"governingLaw": "Delaware"' in prompt
    assert '"company": "Acme, Inc."' in prompt


def test_limits_the_assistant_to_the_mutual_nda():
    prompt = build_system_prompt(date(2026, 12, 7), NdaFields())
    assert "only document you can prepare" in prompt
    assert "Never invent" in prompt


def test_asks_one_question_at_a_time_through_every_field_in_order():
    prompt = build_system_prompt(date(2026, 12, 7), NdaFields())
    assert "exactly one question per message" in prompt
    order = [
        "party1.company",
        "party1.name",
        "party1.title",
        "party1.noticeAddress",
        "party2.company",
        "party2.name",
        "party2.title",
        "party2.noticeAddress",
        "(purpose)",
        "(effectiveDate)",
        "(mndaTerm)",
        "(confidentialityTerm)",
        "(governingLaw)",
        "(jurisdiction)",
        "(modifications)",
    ]
    positions = [prompt.index(field) for field in order]
    assert positions == sorted(positions)
