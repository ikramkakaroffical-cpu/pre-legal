/**
 * Every document except the Mutual NDA (which has its own code in nda.ts).
 *
 * What to ask for each document comes from templates/document-specs.json, the same file the
 * backend uses. The details the user gives are plain text; this file turns them into the
 * document as Markdown: a Cover Page, the signature table, then the Standard Terms.
 * Pure functions only, so they are easy to test.
 */

import type { ChecklistStep } from "@/lib/checklist";
import { fillCell, slug } from "./markdown";
import type { Party } from "@/lib/nda";

export const MUTUAL_NDA = "mutual-nda";

export type PartySpec = { key: string; label: string; hint: string };
export type FieldSpec = {
  key: string;
  label: string;
  question: string;
  example: string;
  default?: string;
  optional?: boolean;
};
export type StepSpec = { label: string; fields: FieldSpec[] };
export type DocumentSpec = {
  id: string;
  name: string;
  shortName: string;
  file: string;
  description: string;
  useWhen: string;
  parties: PartySpec[];
  steps: StepSpec[];
};

/** A document's details: Cover Page values by field key, and each party's details by party key. */
export type DocumentFields = { values: Record<string, string>; parties: Record<string, Party> };

export const emptyDocumentFields = (): DocumentFields => ({ values: {}, parties: {} });

const emptyParty: Party = { name: "", title: "", company: "", noticeAddress: "" };

const partyOf = (fields: DocumentFields, key: string): Party => fields.parties[key] ?? emptyParty;

const allFields = (spec: DocumentSpec) => spec.steps.flatMap((step) => step.fields);

/** True while nothing has been filled in yet. */
export function isBlankDocument(fields: DocumentFields): boolean {
  const anyValue = Object.values(fields.values).some((value) => value.trim());
  const anyParty = Object.values(fields.parties).some((party) => Object.values(party).some((value) => value.trim()));
  return !anyValue && !anyParty;
}

/** The first question, shown by the app as soon as the document is chosen. */
export function firstQuestion(spec: DocumentSpec): string {
  const party = spec.parties[0];
  return `First, the ${party.label} (${party.hint}). What is its full legal name? (For example: Acme, Inc.)`;
}

/** The document as Markdown: Cover Page, signature table, then the Standard Terms. */
export function buildDocumentMarkdown(spec: DocumentSpec, fields: DocumentFields, standardTerms: string): string {
  const rows = allFields(spec)
    .map((field) => `| ${field.label} | ${fillCell(fields.values[field.key] ?? "", field.optional ? "Optional" : "Fill in")} |`)
    .join("\n");

  const [a, b] = spec.parties.map((party) => ({ label: party.label, details: partyOf(fields, party.key) }));
  const partyRow = (label: string, detail: keyof Party, placeholder: string) =>
    `| ${label} | ${fillCell(a.details[detail], placeholder)} | ${fillCell(b.details[detail], placeholder)} |`;

  const coverPage = `# ${spec.name}

## Cover Page

This ${spec.name} consists of this Cover Page and the Common Paper ${spec.name} Standard Terms that follow it. Capitalized terms used in the Standard Terms have the meanings given on this Cover Page.

| Term | Details |
| :--- | :--- |
${rows}

By signing this Cover Page, each party agrees to enter into this ${spec.name}.

| | ${a.label.toUpperCase()} | ${b.label.toUpperCase()} |
| :--- | :--- | :--- |
| Signature | | |
${partyRow("Print Name", "name", "Name")}
${partyRow("Title", "title", "Title")}
${partyRow("Company", "company", "Company")}
${partyRow("Notice Address", "noticeAddress", "Email or postal address")}
| Date | | |`;

  return `${coverPage}\n\n---\n\n${standardTerms}\n`;
}

/** A tidy download file name, e.g. "Pilot-Acme-Inc-Globex.md". */
export function documentFileName(spec: DocumentSpec, fields: DocumentFields): string {
  const companies = spec.parties.map((party) => slug(partyOf(fields, party.key).company));
  return `${[slug(spec.shortName), ...companies].filter(Boolean).join("-")}.md`;
}

/**
 * The checklist: one step per party, then the document's own steps. A party is done when all
 * its details are filled in; a step when each of its fields has a value. An optional field the
 * user skipped also counts once the assistant has confirmed it.
 */
export function documentSteps(spec: DocumentSpec, fields: DocumentFields, confirmed: ReadonlySet<string>): ChecklistStep[] {
  const partySteps = spec.parties.map((party) => {
    const details = partyOf(fields, party.key);
    return { label: party.label, done: Boolean(details.company && details.name && details.title && details.noticeAddress) };
  });
  const fieldSteps = spec.steps.map((step) => ({
    label: step.label,
    done: step.fields.every(
      (field) => Boolean(fields.values[field.key]?.trim()) || (field.optional === true && confirmed.has(field.key)),
    ),
  }));
  return [...partySteps, ...fieldSteps];
}

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, fallback: string) => (typeof value === "string" ? value : fallback);

/**
 * Details from the server, checked value by value against the document's spec. Anything
 * missing, unknown or invalid keeps the fallback, so a bad response never breaks the preview.
 */
export function coerceDocumentFields(spec: DocumentSpec, raw: unknown, fallback: DocumentFields): DocumentFields {
  if (!isObject(raw)) return fallback;
  const rawValues = isObject(raw.values) ? raw.values : {};
  const rawParties = isObject(raw.parties) ? raw.parties : {};

  const values: Record<string, string> = {};
  for (const field of allFields(spec)) {
    const value = text(rawValues[field.key], fallback.values[field.key] ?? "");
    if (value) values[field.key] = value;
  }
  const parties: Record<string, Party> = {};
  for (const party of spec.parties) {
    const current = partyOf(fallback, party.key);
    const given = isObject(rawParties[party.key]) ? (rawParties[party.key] as Raw) : {};
    parties[party.key] = {
      name: text(given.name, current.name),
      title: text(given.title, current.title),
      company: text(given.company, current.company),
      noticeAddress: text(given.noticeAddress, current.noticeAddress),
    };
  }
  return { values, parties };
}
