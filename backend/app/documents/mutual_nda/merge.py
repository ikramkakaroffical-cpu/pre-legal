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


def confirmed_fields(merged: NdaFields, patch: NdaPatch) -> list[str]:
    """Names of the fields Claude set or confirmed this turn, given the merged result.

    Unlike apply_patch's list, this includes values that were already the same, e.g. when the
    user accepts a default ("1 year is fine"). Invalid values were dropped, so they don't count.
    """
    confirmed: list[str] = []
    for name, value in patch.model_dump(exclude_none=True).items():
        if name in ("party1", "party2"):
            party = getattr(merged, name)
            confirmed += [f"{name}.{key}" for key, v in value.items() if getattr(party, key) == _clean(v)]
        elif getattr(merged, name) == _clean(value):
            confirmed.append(name)
    return confirmed


def _clean(value: Any) -> Any:
    return value.strip() if isinstance(value, str) else value


def _set(model: BaseModel, key: str, value: Any) -> bool:
    value = _clean(value)
    if getattr(model, key) == value:
        return False
    try:
        setattr(model, key, value)  # validate_assignment applies the field's rules
    except ValidationError:
        logger.warning("Dropped an invalid value for %s", key)  # never log the value itself
        return False
    return True
