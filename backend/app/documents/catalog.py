"""The documents Pre-Legal can draft, read from templates/document-specs.json.

The same file drives the frontend (cover page, checklist), so the questions asked and the
fields shown always match.
"""
# ruff: noqa: N815

import json
from functools import cache
from pathlib import Path

from fastapi import Request
from pydantic import BaseModel

# The Mutual NDA has its own dedicated code (app/documents/mutual_nda); every other
# document uses the shared code in app/documents/generic.
MUTUAL_NDA = "mutual-nda"

# The details collected for every party, in the order they are asked.
PARTY_DETAILS = {
    "company": "full legal name",
    "name": "full name of the person signing",
    "title": "job title of the person signing",
    "noticeAddress": "email or postal address for legal notices",
}


class PartySpec(BaseModel):
    key: str
    label: str
    hint: str


class FieldSpec(BaseModel):
    key: str
    label: str
    question: str
    example: str
    default: str | None = None
    optional: bool = False


class StepSpec(BaseModel):
    label: str
    fields: list[FieldSpec]


class DocumentSpec(BaseModel):
    id: str
    name: str
    shortName: str
    file: str
    description: str
    useWhen: str
    parties: list[PartySpec]
    steps: list[StepSpec]

    @property
    def fields(self) -> list[FieldSpec]:
        return [field for step in self.steps for field in step.fields]

    @property
    def keys(self) -> list[str]:
        """Every key Claude may set: "<party>.<detail>" for the parties, then the fields."""
        party_keys = [f"{party.key}.{detail}" for party in self.parties for detail in PARTY_DETAILS]
        return party_keys + [field.key for field in self.fields]


class _SpecsFile(BaseModel):
    documents: list[DocumentSpec]


@cache
def load_catalog(path: Path) -> dict[str, DocumentSpec]:
    specs = _SpecsFile.model_validate(json.loads(path.read_text(encoding="utf-8")))
    return {doc.id: doc for doc in specs.documents}


def get_catalog(request: Request) -> dict[str, DocumentSpec]:
    """FastAPI dependency: every document Pre-Legal can draft, by id."""
    return load_catalog(request.app.state.settings.specs_path)
