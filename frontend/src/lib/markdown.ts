/** Putting user text into a Markdown document safely. Shared by every document type. */

/** Escape characters that Markdown would treat as formatting, so user text shows exactly as typed. */
export function escapeMarkdown(text: string): string {
  return text
    .replace(/[\\`*_[\]<>#|~]/g, "\\$&")
    .replace(/^(\s*)([-+=])/gm, "$1\\$2") // a line starting "-", "+" or "=" could become a bullet, rule or heading
    .replace(/^(\s*)(\d+)([.)])/gm, "$1$2\\$3"); // a line starting "1." or "1)" would become a numbered list
}

/** User text, escaped, or a bracketed placeholder when left blank. Line breaks are kept. */
export function fill(value: string, placeholder: string): string {
  const trimmed = value.trim();
  return trimmed ? escapeMarkdown(trimmed).replace(/\n/g, "  \n") : `[${placeholder}]`;
}

/** Same as fill(), but safe inside a single table cell (no line breaks). */
export function fillCell(value: string, placeholder: string): string {
  return fill(value.replace(/\s*\n\s*/g, ", "), placeholder);
}

/**
 * A template's Markdown without its <span> tags: defined terms (e.g. "Customer") in italics,
 * section headings in bold, and anything else (such as empty anchors) reduced to its text.
 */
export function prepareStandardTerms(markdown: string): string {
  return markdown
    .replace(/<span class="[a-z_]*_link"[^>]*>(.*?)<\/span>/g, "_$1_")
    .replace(/<span class="header_\d"[^>]*>(.*?)<\/span>/g, "**$1**")
    .replace(/<span[^>]*>(.*?)<\/span>/g, "$1")
    .trim();
}

/** Text made safe for a file name, e.g. "Acme, Inc." -> "Acme-Inc". */
export function slug(text: string): string {
  return text.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "");
}

export const DRAFT_NOTICE =
  "**Draft, subject to legal review.** This document was prepared with Pre-Legal from a Common Paper standard template. It is not legal advice. Have a qualified lawyer review it before anyone signs.";

/** The document with the draft notice placed right under its title (or at the top if it has none). */
export function withDraftNotice(markdown: string): string {
  const notice = `> ${DRAFT_NOTICE}`;
  const match = /^# .*\n/.exec(markdown);
  return match ? `${match[0]}\n${notice}\n${markdown.slice(match[0].length)}` : `${notice}\n\n${markdown}`;
}
