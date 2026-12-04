/**
 * The short list of steps shown above the chat, so the user always knows what is still to come.
 * Pure functions only, so they are easy to test.
 */

import type { NdaFormData, Party } from "@/lib/nda";

export type ChecklistStep = { label: string; done: boolean };

const filled = (party: Party) => Boolean(party.company && party.name && party.title && party.noticeAddress);

/**
 * The steps, in the order the assistant asks about them.
 *
 * `confirmed` holds the names of fields the assistant has set or confirmed (e.g. "purpose",
 * "party1.company"). It matters for fields that start with a default (purpose, dates, terms):
 * their value alone can't say whether the user has answered yet. Optional fields (changes to
 * the standard terms) are not a step.
 */
export function checklistSteps(data: NdaFormData, confirmed: ReadonlySet<string>): ChecklistStep[] {
  const any = (...names: string[]) => names.some((name) => confirmed.has(name));
  return [
    { label: "Your company", done: Boolean(data.party1.company) },
    { label: "You", done: filled(data.party1) },
    { label: "Other company", done: filled(data.party2) },
    { label: "Purpose", done: Boolean(data.purpose) && any("purpose") },
    {
      label: "Dates & terms",
      done:
        Boolean(data.effectiveDate) &&
        any("effectiveDate") &&
        any("mndaTerm", "mndaTermYears") &&
        any("confidentialityTerm", "confidentialityTermYears"),
    },
    { label: "Law & courts", done: Boolean(data.governingLaw && data.jurisdiction) },
  ];
}

/** The `confirmed` list from the server, keeping only strings. */
export function coerceConfirmed(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((name): name is string => typeof name === "string") : [];
}
