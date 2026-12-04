import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  MUTUAL_NDA,
  buildDocumentMarkdown,
  coerceDocumentFields,
  documentFileName,
  documentSteps,
  emptyDocumentFields,
  firstQuestion,
  isBlankDocument,
  type DocumentFields,
  type DocumentSpec,
} from "./documents";
import { prepareStandardTerms } from "./markdown";

const templatesDir = path.join(__dirname, "..", "..", "..", "templates");
const catalog: DocumentSpec[] = JSON.parse(readFileSync(path.join(templatesDir, "document-specs.json"), "utf-8")).documents;
const pilot = catalog.find((doc) => doc.id === "pilot-agreement")!;
const others = catalog.filter((doc) => doc.id !== MUTUAL_NDA);

const acme = { company: "Acme, Inc.", name: "Jane Doe", title: "CEO", noticeAddress: "legal@acme.com" };
const globex = { company: "Globex", name: "John Roe", title: "CTO", noticeAddress: "1 Main St\nDover, DE" };

describe("the document catalog", () => {
  it("has the Mutual NDA and 10 other documents, each with two parties", () => {
    expect(catalog.map((doc) => doc.id)).toContain(MUTUAL_NDA);
    expect(others).toHaveLength(10);
    for (const doc of others) expect(doc.parties).toHaveLength(2);
  });
});

describe("buildDocumentMarkdown", () => {
  it.each(others.map((doc) => [doc.id, doc] as const))("%s: cover page, parties, then the standard terms", (_, doc) => {
    const terms = prepareStandardTerms(readFileSync(path.join(templatesDir, doc.file), "utf-8"));
    const markdown = buildDocumentMarkdown(doc, emptyDocumentFields(), terms);
    expect(markdown).toMatch(new RegExp(`^# ${doc.name}\\n\\n## Cover Page`));
    for (const party of doc.parties) expect(markdown).toContain(party.label.toUpperCase());
    for (const step of doc.steps) for (const field of step.fields) expect(markdown).toContain(`| ${field.label} |`);
    expect(markdown).toContain(terms);
    expect(markdown).not.toContain("<span");
  });

  it("fills in the values and parties, with placeholders for the rest", () => {
    const fields: DocumentFields = {
      values: { pilotPeriod: "30 days", product: "Acme Analytics" },
      parties: { provider: acme, customer: globex },
    };
    const markdown = buildDocumentMarkdown(pilot, fields, "# Pilot Agreement");
    expect(markdown).toContain("| Pilot Period | 30 days |");
    expect(markdown).toContain("| Governing Law | [Fill in] |");
    expect(markdown).toContain("| Company | Acme, Inc. | Globex |");
    expect(markdown).toContain("| Notice Address | legal@acme.com | 1 Main St, Dover, DE |");
  });

  it("shows HTML and Markdown in the user's text as plain text", () => {
    const fields: DocumentFields = { values: { product: "<b>x</b> | **y**" }, parties: {} };
    expect(buildDocumentMarkdown(pilot, fields, "")).toContain("| Product | \\<b\\>x\\</b\\> \\| \\*\\*y\\*\\* |");
  });
});

describe("isBlankDocument", () => {
  it("is blank until any value or party detail is filled in", () => {
    expect(isBlankDocument(emptyDocumentFields())).toBe(true);
    expect(isBlankDocument({ values: { product: "  " }, parties: { provider: { ...acme, company: "", name: "", title: "", noticeAddress: "" } } })).toBe(true);
    expect(isBlankDocument({ values: {}, parties: { provider: { ...acme, name: "", title: "", noticeAddress: "" } } })).toBe(false);
    expect(isBlankDocument({ values: { fees: "None" }, parties: {} })).toBe(false);
  });
});

describe("documentSteps", () => {
  const labels = (fields: DocumentFields, confirmed: string[] = []) =>
    documentSteps(pilot, fields, new Set(confirmed)).filter((s) => s.done).map((s) => s.label);

  it("lists the parties, then the document's own steps", () => {
    expect(documentSteps(pilot, emptyDocumentFields(), new Set()).map((s) => s.label)).toEqual([
      "Provider",
      "Customer",
      "Pilot",
      "Law & courts",
    ]);
  });

  it("ticks off a party once all its details are in, and a step once all its fields are", () => {
    expect(labels({ values: {}, parties: { provider: acme, customer: { ...globex, title: "" } } })).toEqual(["Provider"]);
    expect(labels({ values: { governingLaw: "Delaware", chosenCourts: "New Castle County" }, parties: {} })).toEqual([
      "Law & courts",
    ]);
  });

  it("counts a skipped optional field once the assistant has confirmed it", () => {
    const csa = catalog.find((doc) => doc.id === "cloud-service-agreement")!;
    const subscription = csa.steps.find((s) => s.label === "Subscription")!;
    const values = Object.fromEntries(subscription.fields.filter((f) => !f.optional).map((f) => [f.key, "x"]));
    const done = (confirmed: string[]) =>
      documentSteps(csa, { values, parties: {} }, new Set(confirmed)).find((s) => s.label === "Subscription")!.done;
    expect(done([])).toBe(false);
    expect(done(["technicalSupport"])).toBe(true);
  });
});

describe("documentFileName and firstQuestion", () => {
  it("names the file after the document and both companies", () => {
    expect(documentFileName(pilot, { values: {}, parties: { provider: acme, customer: globex } })).toBe("Pilot-Acme-Inc-Globex.md");
    expect(documentFileName(pilot, emptyDocumentFields())).toBe("Pilot.md");
  });

  it("asks for the first party's legal name, with an example", () => {
    expect(firstQuestion(pilot)).toBe(
      "First, the Provider (the company offering the product). What is its full legal name? (For example: Acme, Inc.)",
    );
  });
});

describe("coerceDocumentFields", () => {
  it("keeps only this document's fields and valid text", () => {
    const raw = {
      values: { product: "Acme Analytics", pilotPeriod: 30, rent: "$5" },
      parties: { provider: { company: "Acme, Inc.", name: null }, landlord: { company: "X" } },
    };
    const fallback: DocumentFields = { values: { pilotPeriod: "30 days" }, parties: {} };
    const result = coerceDocumentFields(pilot, raw, fallback);
    expect(result.values).toEqual({ product: "Acme Analytics", pilotPeriod: "30 days" });
    expect(result.parties.provider).toEqual({ company: "Acme, Inc.", name: "", title: "", noticeAddress: "" });
    expect(result.parties).not.toHaveProperty("landlord");
  });

  it("returns the fallback for a malformed response", () => {
    const fallback = emptyDocumentFields();
    expect(coerceDocumentFields(pilot, "nonsense", fallback)).toBe(fallback);
  });
});
