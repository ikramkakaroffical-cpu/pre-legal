"""Applies Claude's changes to the current NDA fields."""

import logging
from typing import Any

from pydantic import BaseModel, ValidationError

from app.documents.mutual_nda.schemas import NdaFields, NdaPatch

logger = logging.getLogger(__name__)


def apply_patch(current: NdaFields, patch: NdaPatch) -> tuple[NdaFields, list[str]]:
    """Return the updated fields and the names of the fields that changed.

    null means "leave as is"; "" clears a text field. Invalid values (e.g. 0 years, a bad
    date) are dropped, so one bad value never loses the rest of the turn.
    """
    result = current.model_copy(deep=True)
    updated: list[str] = []
    for name, value in patch.model_dump(exclude_none=True).items():
        if name in ("party1", "party2"):
            party = getattr(result, name)
            updated += [f"{name}.{key}" for key, v in value.items() if _set(party, key, v)]
        elif _set(result, name, value):
            updated.append(name)
    return result, updated


def _set(model: BaseModel, key: str, value: Any) -> bool:
    if isinstance(value, str):
        value = value.strip()
    if getattr(model, key) == value:
        return False
    try:
        setattr(model, key, value)  # validate_assignment applies the field's rules
    except ValidationError:
        logger.warning("Dropped an invalid value for %s", key)  # never log the value itself
        return False
    return True
