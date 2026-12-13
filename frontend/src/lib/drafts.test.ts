import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { DocumentSpec } from "./documents";
import { draftTitle, restoreState } from "./drafts";
import { DRAFT_NOTICE, withDraftNotice } from "./markdown";
import { defaultNdaFormData } from "./nda";

const templatesDir = path.join(__dirname, "..", "..", "..", "templates");
const catalog: DocumentSpec[] = JSON.parse(readFileSync(path.join(templatesDir, "document-specs.json"), "utf-8")).documents;
const pilot = catalog.find((doc) => doc.id === "pilot-agreement")!;
const nda = catalog.find((doc) => doc.id === "mutual-nda")!;

describe("withDraftNotice", () => {
  it("puts the draft notice right under the title, as a callout", () => {
    expect(withDraftNotice("# Pilot Agreement\n\n## Cover Page")).toBe(
      `# Pilot Agreement\n\n> ${DRAFT_NOTICE}\n\n## Cover Page`,
    );
    expect(DRAFT_NOTICE).toContain("Draft, subject to legal review.");
    expect(DRAFT_NOTICE).toContain("not legal advice");
  });

  it("puts it at the top when there is no title", () => {
    expect(withDraftNotice("Text")).toBe(`> ${DRAFT_NOTICE}\n\nText`);
  });
});

describe("draftTitle", () => {
  it("names the document and both companies", () => {
    expect(draftTitle(pilot, ["Acme, Inc.", " Globex "])).toBe("Pilot · Acme, Inc. & Globex");
    expect(draftTitle(nda, ["Acme, Inc.", ""])).toBe("Mutual NDA · Acme, Inc.");
  });

  it("uses the full document name before any company is known", () => {
    expect(draftTitle(pilot, ["", ""])).toBe("Pilot Agreement");
  });
});

describe("restoreState", () => {
  const saved = {
    version: 1,
    documentId: "pilot-agreement",
    messages: [
      { id: "local-1", role: "assistant", content: "First, the Provider…", local: true },
      { id: "user-2", role: "user", content: "Acme, Inc." },
      { id: "bad", role: "system", content: "ignored" },
      "nonsense",
    ],
    docFields: { values: { pilotPeriod: "30 days", rent: "$5" }, parties: { provider: { company: "Acme, Inc." } } },
    confirmed: ["provider.company", 7],
  };

  it("brings back the document, chat, details and checklist progress", () => {
    const restored = restoreState(saved, catalog)!;
    expect(restored.spec.id).toBe("pilot-agreement");
    expect(restored.messages).toEqual([
      { id: "local-1", role: "assistant", content: "First, the Provider…", local: true },
      { id: "user-2", role: "user", content: "Acme, Inc." },
    ]);
    expect(restored.docFields.values).toEqual({ pilotPeriod: "30 days" });
    expect(restored.docFields.parties.provider.company).toBe("Acme, Inc.");
    expect(restored.confirmed).toEqual(["provider.company"]);
  });

  it("restores the Mutual NDA's own fields", () => {
    const restored = restoreState({ documentId: "mutual-nda", ndaData: { governingLaw: "Delaware" } }, catalog)!;
    expect(restored.ndaData).toEqual({ ...defaultNdaFormData, governingLaw: "Delaware" });
  });

  it("refuses unknown documents and malformed data", () => {
    expect(restoreState({ ...saved, documentId: "employment-contract" }, catalog)).toBeNull();
    expect(restoreState("nonsense", catalog)).toBeNull();
    expect(restoreState(null, catalog)).toBeNull();
  });
});
