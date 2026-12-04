"""Applies Claude's updates to a document's details."""

import logging

from pydantic import ValidationError

from app.documents.catalog import DocumentSpec
from app.documents.generic.schemas import MAX_VALUE_LENGTH, DocumentFields
from app.documents.mutual_nda.schemas import Party

logger = logging.getLogger(__name__)


def keep_known(spec: DocumentSpec, fields: DocumentFields) -> DocumentFields:
    """Only the fields and parties this document has; anything else the browser sent is dropped."""
    field_keys = {field.key for field in spec.fields}
    party_keys = {party.key for party in spec.parties}
    return DocumentFields(
        values={key: value for key, value in fields.values.items() if key in field_keys},
        parties={key: party for key, party in fields.parties.items() if key in party_keys},
    )


def apply_updates(
    spec: DocumentSpec, current: DocumentFields, updates: list
) -> tuple[DocumentFields, list[str], list[str]]:
    """Return the new details, the keys that changed, and the keys set or confirmed.

    Each update has `.key` and `.value`. Unknown keys and invalid values (too long) are
    dropped, so one bad value never loses the rest of the turn.
    """
    result = current.model_copy(deep=True)
    allowed = set(spec.keys)
    updated: list[str] = []
    confirmed: list[str] = []
    for update in updates:
        key, value = update.key, update.value.strip()
        if key not in allowed:
            continue
        if "." in key:
            party_key, detail = key.split(".", 1)
            party = result.parties.setdefault(party_key, Party())
            old = getattr(party, detail)
            try:
                setattr(party, detail, value)  # validate_assignment applies the length rules
            except ValidationError:
                logger.warning("Dropped an invalid value for %s", key)  # never log the value itself
                continue
        else:
            if len(value) > MAX_VALUE_LENGTH:
                logger.warning("Dropped an invalid value for %s", key)
                continue
            old = result.values.get(key, "")
            result.values[key] = value
        confirmed.append(key)
        if old != value:
            updated.append(key)
    return result, updated, confirmed
