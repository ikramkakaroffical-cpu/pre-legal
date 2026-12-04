from app.documents.mutual_nda.merge import apply_patch, confirmed_fields
from app.documents.mutual_nda.schemas import DEFAULT_PURPOSE, NdaFields, Party
from tests.helpers import party_patch, patch


def test_only_the_given_fields_change():
    fields, updated = apply_patch(NdaFields(), patch(governingLaw="Delaware", mndaTermYears=2))
    assert fields.governingLaw == "Delaware"
    assert fields.mndaTermYears == 2
    assert fields.purpose == DEFAULT_PURPOSE
    assert sorted(updated) == ["governingLaw", "mndaTermYears"]


def test_null_leaves_values_alone():
    current = NdaFields(governingLaw="Delaware", party1=Party(company="Acme"))
    fields, updated = apply_patch(current, patch())
    assert fields == current
    assert updated == []


def test_empty_string_clears_a_text_field():
    fields, updated = apply_patch(NdaFields(modifications="No section 8."), patch(modifications=""))
    assert fields.modifications == ""
    assert updated == ["modifications"]


def test_does_not_change_the_input():
    current = NdaFields()
    apply_patch(current, patch(governingLaw="Delaware"))
    assert current.governingLaw == ""


def test_party_changes_only_touch_the_given_keys():
    current = NdaFields(party1=Party(company="Acme", name="Jane Doe"))
    fields, updated = apply_patch(current, patch(party1=party_patch(title="CEO")))
    assert fields.party1 == Party(company="Acme", name="Jane Doe", title="CEO")
    assert fields.party2 == Party()
    assert updated == ["party1.title"]


def test_values_are_trimmed():
    fields, _ = apply_patch(NdaFields(), patch(jurisdiction="  New Castle, DE \n"))
    assert fields.jurisdiction == "New Castle, DE"


def test_unchanged_values_are_not_reported():
    current = NdaFields(governingLaw="Delaware")
    _, updated = apply_patch(current, patch(governingLaw="Delaware", jurisdiction="Dover, DE"))
    assert updated == ["jurisdiction"]


def test_out_of_range_years_are_dropped():
    fields, updated = apply_patch(NdaFields(), patch(mndaTermYears=0, confidentialityTermYears=100))
    assert (fields.mndaTermYears, fields.confidentialityTermYears) == (1, 1)
    assert updated == []


def test_bad_dates_are_dropped_but_good_values_still_apply():
    for bad in ("2026-13-01", "12/01/2026", "20261201", "next monday"):
        fields, updated = apply_patch(NdaFields(), patch(effectiveDate=bad, governingLaw="Delaware"))
        assert fields.effectiveDate == ""
        assert updated == ["governingLaw"]


def test_a_real_date_is_accepted():
    fields, updated = apply_patch(NdaFields(), patch(effectiveDate="2026-12-07"))
    assert fields.effectiveDate == "2026-12-07"
    assert updated == ["effectiveDate"]


def test_term_choices_switch():
    fields, _ = apply_patch(NdaFields(), patch(mndaTerm="untilTerminated", confidentialityTerm="perpetuity"))
    assert (fields.mndaTerm, fields.confidentialityTerm) == ("untilTerminated", "perpetuity")


def test_confirmed_includes_accepted_defaults_that_did_not_change():
    p = patch(purpose=DEFAULT_PURPOSE, mndaTerm="expires", mndaTermYears=1, governingLaw="Delaware")
    merged, updated = apply_patch(NdaFields(), p)
    assert updated == ["governingLaw"]
    assert sorted(confirmed_fields(merged, p)) == ["governingLaw", "mndaTerm", "mndaTermYears", "purpose"]


def test_confirmed_includes_party_fields_and_skips_invalid_values():
    p = patch(mndaTermYears=0, party1=party_patch(company="  Acme, Inc. "))
    merged, _ = apply_patch(NdaFields(), p)
    assert confirmed_fields(merged, p) == ["party1.company"]


def test_nothing_confirmed_for_an_empty_patch():
    assert confirmed_fields(NdaFields(), patch()) == []
