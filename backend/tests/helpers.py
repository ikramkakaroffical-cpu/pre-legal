"""Builders for test data."""

from app.documents.mutual_nda.schemas import NdaPatch, NdaTurn, PartyPatch

_EMPTY_PARTY = dict(name=None, title=None, company=None, noticeAddress=None)
_EMPTY_PATCH = dict(
    purpose=None,
    effectiveDate=None,
    mndaTerm=None,
    mndaTermYears=None,
    confidentialityTerm=None,
    confidentialityTermYears=None,
    governingLaw=None,
    jurisdiction=None,
    modifications=None,
    party1=None,
    party2=None,
)


def party_patch(**values) -> PartyPatch:
    return PartyPatch(**{**_EMPTY_PARTY, **values})


def patch(**values) -> NdaPatch:
    """An NdaPatch with every field null except the ones given."""
    return NdaPatch(**{**_EMPTY_PATCH, **values})


def turn(reply: str = "Thanks! Who signs for Acme?", **values) -> NdaTurn:
    return NdaTurn(reply=reply, updates=patch(**values))
