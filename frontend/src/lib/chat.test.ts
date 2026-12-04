import { describe, expect, it } from "vitest";
import { coerceNdaFields, localMessage, markAllLocal, newMessage, selectionGreeting, toApiMessages } from "./chat";
import { ChatApiError, describeError } from "./chatApi";
import { defaultNdaFormData, type NdaFormData } from "./nda";

const filled: NdaFormData = {
  purpose: "Sharing product roadmaps.",
  effectiveDate: "2026-12-07",
  mndaTerm: "untilTerminated",
  mndaTermYears: 3,
  confidentialityTerm: "perpetuity",
  confidentialityTermYears: 5,
  governingLaw: "Delaware",
  jurisdiction: "New Castle, DE",
  modifications: "None of section 8.",
  party1: { name: "Jane Doe", title: "CEO", company: "Acme, Inc.", noticeAddress: "legal@acme.com" },
  party2: { name: "John Roe", title: "CTO", company: "Globex", noticeAddress: "1 Main St" },
};

describe("toApiMessages", () => {
  it("drops the greeting and keeps only role and content", () => {
    const messages = [localMessage("Hi! What document?"), newMessage("user", "Hi"), newMessage("assistant", "Hello")];
    expect(toApiMessages(messages)).toEqual([
      { role: "user", content: "Hi" },
      { role: "assistant", content: "Hello" },
    ]);
  });
});

describe("markAllLocal", () => {
  it("keeps the messages on screen but stops them being sent", () => {
    const messages = markAllLocal([newMessage("user", "A pilot please"), newMessage("assistant", "Great.")]);
    expect(messages.map((m) => m.content)).toEqual(["A pilot please", "Great."]);
    expect(toApiMessages(messages)).toEqual([]);
  });
});

describe("selectionGreeting", () => {
  it("asks what document is needed and lists the options", () => {
    const text = selectionGreeting(["Mutual NDA", "Pilot Agreement"]);
    expect(text).toContain("What document do you need?");
    expect(text).toContain("Mutual NDA, Pilot Agreement.");
  });
});

describe("newMessage", () => {
  it("gives every message its own id", () => {
    expect(newMessage("user", "a").id).not.toBe(newMessage("user", "a").id);
  });
});

describe("coerceNdaFields", () => {
  it("passes valid fields through unchanged", () => {
    expect(coerceNdaFields(structuredClone(filled), defaultNdaFormData)).toEqual(filled);
  });

  it("keeps the fallback for anything missing", () => {
    const result = coerceNdaFields({ governingLaw: "Delaware", party1: { company: "Acme" } }, filled);
    expect(result.governingLaw).toBe("Delaware");
    expect(result.party1).toEqual({ ...filled.party1, company: "Acme" });
    expect(result.purpose).toBe(filled.purpose);
    expect(result.party2).toEqual(filled.party2);
  });

  it("rejects years outside whole numbers 1 to 99", () => {
    for (const bad of [0, 100, 2.5, "3", null]) {
      expect(coerceNdaFields({ mndaTermYears: bad }, filled).mndaTermYears).toBe(3);
    }
    expect(coerceNdaFields({ mndaTermYears: 99 }, filled).mndaTermYears).toBe(99);
  });

  it("rejects dates that aren't real yyyy-mm-dd dates, but allows clearing", () => {
    for (const bad of ["2026-13-01", "2026-02-30", "12/07/2026", 20261207]) {
      expect(coerceNdaFields({ effectiveDate: bad }, filled).effectiveDate).toBe("2026-12-07");
    }
    expect(coerceNdaFields({ effectiveDate: "" }, filled).effectiveDate).toBe("");
    expect(coerceNdaFields({ effectiveDate: "2028-02-29" }, filled).effectiveDate).toBe("2028-02-29");
  });

  it("rejects unknown term choices", () => {
    const result = coerceNdaFields({ mndaTerm: "forever", confidentialityTerm: "years" }, filled);
    expect(result.mndaTerm).toBe("untilTerminated");
    expect(result.confidentialityTerm).toBe("years");
  });

  it("rejects non-text values for text fields", () => {
    const result = coerceNdaFields({ governingLaw: 42, party2: { company: ["Globex"] } }, filled);
    expect(result.governingLaw).toBe("Delaware");
    expect(result.party2.company).toBe("Globex");
  });

  it("returns the fallback for input that isn't an object", () => {
    for (const bad of [null, undefined, "fields", [1, 2], 7]) {
      expect(coerceNdaFields(bad, filled)).toBe(filled);
    }
  });
});

describe("describeError", () => {
  it("shows the server's message for API errors and a generic one otherwise", () => {
    expect(describeError(new ChatApiError("The assistant is busy.", 429))).toBe("The assistant is busy.");
    expect(describeError(new TypeError("boom"))).toBe("Something went wrong. Please try again.");
  });
});
