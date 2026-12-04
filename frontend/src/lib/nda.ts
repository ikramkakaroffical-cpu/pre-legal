/**
 * Mutual NDA document model.
 *
 * Turns the user's form answers into the full Mutual NDA as Markdown:
 * the Common Paper Cover Page (filled in) followed by the Standard Terms.
 * The same Markdown drives the on-screen preview and the downloaded file.
 */

export type Party = {
  name: string;
  title: string;
  company: string;
  noticeAddress: string;
};

export type NdaFormData = {
  purpose: string;
  /** ISO date (yyyy-mm-dd), or "" if not chosen yet. */
  effectiveDate: string;
  mndaTerm: "expires" | "untilTerminated";
  mndaTermYears: number;
  confidentialityTerm: "years" | "perpetuity";
  confidentialityTermYears: number;
  governingLaw: string;
  jurisdiction: string;
  modifications: string;
  party1: Party;
  party2: Party;
};

const emptyParty: Party = { name: "", title: "", company: "", noticeAddress: "" };

export const defaultNdaFormData: NdaFormData = {
  purpose:
    "Evaluating whether to enter into a business relationship with the other party.",
  effectiveDate: "",
  mndaTerm: "expires",
  mndaTermYears: 1,
  confidentialityTerm: "years",
  confidentialityTermYears: 1,
  governingLaw: "",
  jurisdiction: "",
  modifications: "",
  party1: emptyParty,
  party2: emptyParty,
};

/** Today's date as yyyy-mm-dd in the user's local time zone. */
export function todayIsoDate(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * True while nothing has been filled in yet: every field still has its default value.
 * The Effective Date counts as untouched while it is blank or today (the automatic default).
 */
export function isBlankNda(data: NdaFormData, today: string): boolean {
  const d = defaultNdaFormData;
  const isEmptyParty = (p: Party) => !p.name && !p.title && !p.company && !p.noticeAddress;
  return (
    (data.effectiveDate === "" || data.effectiveDate === today) &&
    data.purpose === d.purpose &&
    data.mndaTerm === d.mndaTerm &&
    data.mndaTermYears === d.mndaTermYears &&
    data.confidentialityTerm === d.confidentialityTerm &&
    data.confidentialityTermYears === d.confidentialityTermYears &&
    data.governingLaw === d.governingLaw &&
    data.jurisdiction === d.jurisdiction &&
    data.modifications === d.modifications &&
    isEmptyParty(data.party1) &&
    isEmptyParty(data.party2)
  );
}

/** "2026-11-30" -> "November 30, 2026". */
function formatDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-US", {
    dateStyle: "long",
    timeZone: "UTC",
  });
}

function years(count: number): string {
  return `${count} year${count === 1 ? "" : "s"}`;
}

/** Escape characters that Markdown would treat as formatting, so user text shows exactly as typed. */
function escapeMarkdown(text: string): string {
  return text
    .replace(/[\\`*_[\]<>#|~]/g, "\\$&")
    .replace(/^(\s*)([-+=])/gm, "$1\\$2") // a line starting "-", "+" or "=" could become a bullet, rule or heading
    .replace(/^(\s*)(\d+)([.)])/gm, "$1$2\\$3"); // a line starting "1." or "1)" would become a numbered list
}

/** User text, escaped, or a bracketed placeholder when left blank. Line breaks are kept. */
function fill(value: string, placeholder: string): string {
  const trimmed = value.trim();
  return trimmed ? escapeMarkdown(trimmed).replace(/\n/g, "  \n") : `[${placeholder}]`;
}

/** Same as fill(), but safe inside a single table cell (no line breaks). */
function fillCell(value: string, placeholder: string): string {
  return fill(value.replace(/\s*\n\s*/g, ", "), placeholder);
}

/** Standard Terms Markdown, with the template's <span> field markers turned into italics. */
export function prepareStandardTerms(markdown: string): string {
  return markdown.replace(/<span class="[^"]*">(.*?)<\/span>/g, "_$1_").trim();
}

function coverPage(data: NdaFormData): string {
  const { party1: p1, party2: p2 } = data;

  const mndaTerm =
    data.mndaTerm === "expires"
      ? `Expires ${years(data.mndaTermYears)} from the Effective Date.`
      : "Continues until terminated in accordance with the terms of the MNDA.";

  const confidentialityTerm =
    data.confidentialityTerm === "years"
      ? `${years(data.confidentialityTermYears)} from the Effective Date, but in the case of trade secrets until Confidential Information is no longer considered a trade secret under applicable laws.`
      : "In perpetuity.";

  const row = (label: string, field: keyof Party, placeholder: string) =>
    `| ${label} | ${fillCell(p1[field], placeholder)} | ${fillCell(p2[field], placeholder)} |`;

  return `# Mutual Non-Disclosure Agreement

## Cover Page

This Mutual Non-Disclosure Agreement (the “MNDA”) consists of: (1) this Cover Page (“**Cover Page**”) and (2) the Common Paper Mutual NDA Standard Terms Version 1.0 (“**Standard Terms**”) identical to those posted at [commonpaper.com/standards/mutual-nda/1.0](https://commonpaper.com/standards/mutual-nda/1.0). Any modifications of the Standard Terms should be made on the Cover Page, which will control over conflicts with the Standard Terms.

### Purpose

${fill(data.purpose, "How Confidential Information may be used")}

### Effective Date

${data.effectiveDate ? formatDate(data.effectiveDate) : "[Effective date]"}

### MNDA Term

${mndaTerm}

### Term of Confidentiality

${confidentialityTerm}

### Governing Law & Jurisdiction

Governing Law: State of ${fill(data.governingLaw.trim().replace(/^state of\s+/i, ""), "Fill in state")}

Jurisdiction: Courts located in ${fill(data.jurisdiction, "Fill in city or county and state")}

### MNDA Modifications

${data.modifications.trim() ? fill(data.modifications, "") : "None."}

By signing this Cover Page, each party agrees to enter into this MNDA as of the Effective Date.

| | PARTY 1 | PARTY 2 |
| :--- | :--- | :--- |
| Signature | | |
${row("Print Name", "name", "Name")}
${row("Title", "title", "Title")}
${row("Company", "company", "Company")}
${row("Notice Address", "noticeAddress", "Email or postal address")}
| Date | | |`;
}

/** The complete Mutual NDA (Cover Page + Standard Terms) as Markdown. */
export function buildNdaMarkdown(data: NdaFormData, standardTerms: string): string {
  return `${coverPage(data)}\n\n---\n\n${standardTerms}\n`;
}

/** A tidy download file name, e.g. "Mutual-NDA-Acme-Inc-Globex.md". */
export function ndaFileName(data: NdaFormData): string {
  const slug = (text: string) =>
    text.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "");
  const parts = ["Mutual-NDA", slug(data.party1.company), slug(data.party2.company)];
  return `${parts.filter(Boolean).join("-")}.md`;
}
