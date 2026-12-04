import { describe, expect, it } from "vitest";
import { checklistSteps, coerceConfirmed } from "./checklist";
import { defaultNdaFormData, type NdaFormData } from "./nda";

const done = (data: NdaFormData, confirmed: string[] = []) =>
  checklistSteps(data, new Set(confirmed))
    .filter((step) => step.done)
    .map((step) => step.label);

const party = { company: "Acme, Inc.", name: "Jane Doe", title: "CEO", noticeAddress: "legal@acme.com" };

describe("checklistSteps", () => {
  it("lists the six steps in the order they are asked, none done at the start", () => {
    const steps = checklistSteps({ ...defaultNdaFormData, effectiveDate: "2026-12-04" }, new Set());
    expect(steps.map((s) => s.label)).toEqual([
      "Your company",
      "You",
      "Other company",
      "Purpose",
      "Dates & terms",
      "Law & courts",
    ]);
    expect(steps.every((s) => !s.done)).toBe(true);
  });

  it("ticks off the parties only when their details are filled in", () => {
    expect(done({ ...defaultNdaFormData, party1: { ...party, name: "", title: "", noticeAddress: "" } })).toEqual([
      "Your company",
    ]);
    expect(done({ ...defaultNdaFormData, party1: party, party2: { ...party, title: "" } })).toEqual([
      "Your company",
      "You",
    ]);
    expect(done({ ...defaultNdaFormData, party1: party, party2: party })).toContain("Other company");
  });

  it("counts defaults (purpose, dates, terms) only once the assistant has confirmed them", () => {
    const data = { ...defaultNdaFormData, effectiveDate: "2026-12-04" };
    expect(done(data, ["purpose"])).toEqual(["Purpose"]);
    expect(done(data, ["effectiveDate", "mndaTerm"])).toEqual([]);
    expect(done(data, ["effectiveDate", "mndaTermYears", "confidentialityTerm"])).toEqual(["Dates & terms"]);
  });

  it("needs both the governing law and the courts", () => {
    expect(done({ ...defaultNdaFormData, governingLaw: "Delaware" })).toEqual([]);
    expect(done({ ...defaultNdaFormData, governingLaw: "Delaware", jurisdiction: "New Castle, DE" })).toEqual([
      "Law & courts",
    ]);
  });
});

describe("coerceConfirmed", () => {
  it("keeps only strings and copes with a missing list", () => {
    expect(coerceConfirmed(["purpose", 3, null, "party1.company"])).toEqual(["purpose", "party1.company"]);
    expect(coerceConfirmed(undefined)).toEqual([]);
    expect(coerceConfirmed("purpose")).toEqual([]);
  });
});
