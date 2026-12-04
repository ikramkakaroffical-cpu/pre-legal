import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildNdaMarkdown,
  defaultNdaFormData,
  isBlankNda,
  ndaFileName,
  prepareStandardTerms,
  todayIsoDate,
  type NdaFormData,
} from "./nda";

const templateText = readFileSync(
  path.join(__dirname, "..", "..", "..", "templates", "Mutual-NDA.md"),
  "utf-8",
);
const standardTerms = prepareStandardTerms(templateText);

const filled: NdaFormData = {
  ...defaultNdaFormData,
  purpose: "Exploring a joint venture.",
  effectiveDate: "2026-11-30",
  mndaTermYears: 2,
  confidentialityTermYears: 3,
  governingLaw: "Delaware",
  jurisdiction: "New Castle, DE",
  modifications: "Section 8 is removed.",
  party1: { name: "Jane Doe", title: "CEO", company: "Acme, Inc.", noticeAddress: "legal@acme.com" },
  party2: { name: "John Roe", title: "CTO", company: "Globex", noticeAddress: "1 Main St, Dover, DE" },
};

const build = (data: Partial<NdaFormData>) => buildNdaMarkdown({ ...filled, ...data }, standardTerms);

/** The text right after a "### Heading" line, up to the next blank line. */
function section(markdown: string, heading: string): string {
  const match = markdown.match(new RegExp(`### ${heading}\\n\\n([\\s\\S]*?)\\n\\n`));
  if (!match) throw new Error(`Section "${heading}" not found`);
  return match[1];
}

/** The table row starting with this label, split into its cells. */
function row(markdown: string, label: string): string[] {
  const line = markdown.split("\n").find((l) => l.startsWith(`| ${label} |`));
  if (!line) throw new Error(`Row "${label}" not found`);
  return line.split(/(?<!\\)\|/).slice(1, -1).map((cell) => cell.trim());
}

describe("buildNdaMarkdown: cover page", () => {
  const md = build({});

  it("fills in every agreement field", () => {
    expect(section(md, "Purpose")).toBe("Exploring a joint venture.");
    expect(section(md, "Effective Date")).toBe("November 30, 2026");
    expect(section(md, "MNDA Term")).toBe("Expires 2 years from the Effective Date.");
    expect(section(md, "Term of Confidentiality")).toMatch(/^3 years from the Effective Date, but in the case of trade secrets/);
    expect(md).toContain("Governing Law: State of Delaware");
    expect(md).toContain("Jurisdiction: Courts located in New Castle, DE");
    expect(section(md, "MNDA Modifications")).toBe("Section 8 is removed.");
  });

  it("fills in both parties in the signature table", () => {
    expect(row(md, "Print Name")).toEqual(["Print Name", "Jane Doe", "John Roe"]);
    expect(row(md, "Title")).toEqual(["Title", "CEO", "CTO"]);
    expect(row(md, "Company")).toEqual(["Company", "Acme, Inc.", "Globex"]);
    expect(row(md, "Notice Address")).toEqual(["Notice Address", "legal@acme.com", "1 Main St, Dover, DE"]);
  });

  it("leaves signature and date rows blank for signing", () => {
    expect(row(md, "Signature")).toEqual(["Signature", "", ""]);
    expect(row(md, "Date")).toEqual(["Date", "", ""]);
  });

  it("uses singular 'year' for 1", () => {
    const one = build({ mndaTermYears: 1, confidentialityTermYears: 1 });
    expect(section(one, "MNDA Term")).toBe("Expires 1 year from the Effective Date.");
    expect(section(one, "Term of Confidentiality")).toMatch(/^1 year from/);
  });

  it("supports open-ended terms", () => {
    const open = build({ mndaTerm: "untilTerminated", confidentialityTerm: "perpetuity" });
    expect(section(open, "MNDA Term")).toBe("Continues until terminated in accordance with the terms of the MNDA.");
    expect(section(open, "Term of Confidentiality")).toBe("In perpetuity.");
  });
});

describe("buildNdaMarkdown: blank fields", () => {
  const md = buildNdaMarkdown(
    { ...defaultNdaFormData, purpose: "  " },
    standardTerms,
  );

  it("shows bracketed placeholders", () => {
    expect(section(md, "Purpose")).toBe("[How Confidential Information may be used]");
    expect(section(md, "Effective Date")).toBe("[Effective date]");
    expect(md).toContain("Governing Law: State of [Fill in state]");
    expect(md).toContain("Jurisdiction: Courts located in [Fill in city or county and state]");
    expect(row(md, "Print Name")).toEqual(["Print Name", "[Name]", "[Name]"]);
    expect(row(md, "Notice Address")).toEqual(["Notice Address", "[Email or postal address]", "[Email or postal address]"]);
  });

  it('says "None." when there are no modifications', () => {
    expect(section(md, "MNDA Modifications")).toBe("None.");
  });
});

describe("buildNdaMarkdown: user input is shown exactly as typed", () => {
  it("escapes HTML so it is never treated as markup", () => {
    const md = build({ party1: { ...filled.party1, name: "<script>alert(1)</script>" } });
    expect(row(md, "Print Name")[1]).toBe("\\<script\\>alert(1)\\</script\\>");
  });

  it("escapes Markdown formatting characters", () => {
    expect(section(build({ purpose: "Use *only* for [review] # now" }), "Purpose")).toBe(
      "Use \\*only\\* for \\[review\\] \\# now",
    );
  });

  it("keeps a | inside a table cell from splitting the cell", () => {
    expect(row(build({ party1: { ...filled.party1, company: "Acme | Inc." } }), "Company")[1]).toBe("Acme \\| Inc.");
  });

  it("joins multi-line addresses so the table row stays on one line", () => {
    const md = build({ party1: { ...filled.party1, noticeAddress: "1 Main St\n  Dover, DE" } });
    expect(row(md, "Notice Address")[1]).toBe("1 Main St, Dover, DE");
  });

  it("keeps line breaks in multi-line text and stops lines turning into lists or headings", () => {
    const md = build({ modifications: "1) First change.\n2. Second change.\n- Third\n---" });
    expect(md).toContain("### MNDA Modifications\n\n1\\) First change.  \n2\\. Second change.  \n\\- Third  \n\\---\n\n");
  });

  it('does not repeat "State of" when the user types it', () => {
    expect(build({ governingLaw: "State of Delaware" })).toContain("Governing Law: State of Delaware\n");
    expect(build({ governingLaw: "state of  Texas" })).toContain("Governing Law: State of Texas\n");
  });
});

describe("Standard Terms", () => {
  it("are appended after the cover page, separated by a rule", () => {
    const md = build({});
    expect(md.indexOf("## Cover Page")).toBeLessThan(md.indexOf("\n---\n\n# Standard Terms"));
    expect(md.endsWith(`${standardTerms}\n`)).toBe(true);
  });

  it("keep the template wording, with field markers turned into italics", () => {
    expect(standardTerms).not.toContain("<span");
    expect(standardTerms).toContain("solely for the _Purpose_;");
    expect(standardTerms).toContain("the laws of the State of _Governing Law_");
    expect(standardTerms.replace(/_([^_]+)_/g, "$1")).toBe(
      templateText.replace(/<span class="[^"]*">(.*?)<\/span>/g, "$1").trim(),
    );
  });

  it("include all 11 sections", () => {
    for (const heading of ["Introduction", "Exceptions", "Term and Termination", "Equitable Relief", "General"]) {
      expect(standardTerms).toContain(`**${heading}**`);
    }
    expect(standardTerms).toMatch(/^11\. \*\*General\*\*/m);
  });
});

describe("ndaFileName", () => {
  it("names the file after both companies", () => {
    expect(ndaFileName(filled)).toBe("Mutual-NDA-Acme-Inc-Globex.md");
  });

  it("falls back to a plain name when companies are blank", () => {
    expect(ndaFileName(defaultNdaFormData)).toBe("Mutual-NDA.md");
  });
});

describe("todayIsoDate", () => {
  it("returns today's local date as yyyy-mm-dd", () => {
    const now = new Date();
    expect(todayIsoDate()).toBe(
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
    );
  });
});

describe("isBlankNda", () => {
  const today = "2026-12-04";

  it("is blank with the defaults, whether the date is unset or today", () => {
    expect(isBlankNda(defaultNdaFormData, today)).toBe(true);
    expect(isBlankNda({ ...defaultNdaFormData, effectiveDate: today }, today)).toBe(true);
  });

  it("is not blank once any detail is filled in", () => {
    const filled: Partial<NdaFormData>[] = [
      { party1: { ...defaultNdaFormData.party1, company: "Acme, Inc." } },
      { party2: { ...defaultNdaFormData.party2, noticeAddress: "legal@globex.com" } },
      { governingLaw: "Delaware" },
      { purpose: "A joint venture." },
      { effectiveDate: "2027-01-05" },
      { mndaTerm: "untilTerminated" },
      { confidentialityTermYears: 3 },
      { modifications: "None of Section 8." },
    ];
    for (const change of filled) {
      expect(isBlankNda({ ...defaultNdaFormData, effectiveDate: today, ...change }, today)).toBe(false);
    }
  });
});
