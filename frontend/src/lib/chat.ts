/**
 * Chat helpers for drafting a document with the AI assistant.
 * Pure functions only (no React, no network), so they are easy to test.
 */

import type { NdaFormData, Party } from "@/lib/nda";

export type ChatRole = "user" | "assistant";

export type UiMessage = {
  id: string;
  role: ChatRole;
  content: string;
  /** Shown in the chat but never sent to the server (e.g. the opening greeting). */
  local?: boolean;
};

export type ApiMessage = { role: ChatRole; content: string };

/** The opening message: which document? Lists what Pre-Legal can draft. */
export function selectionGreeting(documentNames: string[]): string {
  return `Hi! What document do you need? I can draft: ${documentNames.join(", ")}.\n\nTell me which one, or just describe your situation and I'll suggest the best fit. Then I'll walk you through it one short question at a time, so you never have to guess what to write.`;
}

/** The Mutual NDA's first question, shown as soon as the user chooses it. */
export const NDA_FIRST_QUESTION =
  "Let's start with you: what is your company's full legal name? (For example: Acme, Inc.)";

/** A message shown in the chat but never sent to the server. */
export function localMessage(content: string): UiMessage {
  nextId += 1;
  return { id: `local-${nextId}`, role: "assistant", content, local: true };
}

/** Every message so far, marked as shown-only, so a newly chosen document's chat starts fresh. */
export function markAllLocal(messages: UiMessage[]): UiMessage[] {
  return messages.map((message) => ({ ...message, local: true }));
}

let nextId = 0;

export function newMessage(role: ChatRole, content: string): UiMessage {
  nextId += 1;
  return { id: `${role}-${nextId}`, role, content };
}

/** The messages in the shape the server expects, without UI-only messages. */
export function toApiMessages(messages: UiMessage[]): ApiMessage[] {
  return messages.filter((m) => !m.local).map(({ role, content }) => ({ role, content }));
}

type Raw = Record<string, unknown>;

const isObject = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const str = (value: unknown, fallback: string) => (typeof value === "string" ? value : fallback);

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

const years = (value: unknown, fallback: number) =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 99 ? (value as number) : fallback;

/** "" or a real calendar date written as yyyy-mm-dd. */
function isoDate(value: unknown, fallback: string): string {
  if (value === "") return "";
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return fallback;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value) ? value : fallback;
}

function coerceParty(raw: unknown, fallback: Party): Party {
  const p = isObject(raw) ? raw : {};
  return {
    name: str(p.name, fallback.name),
    title: str(p.title, fallback.title),
    company: str(p.company, fallback.company),
    noticeAddress: str(p.noticeAddress, fallback.noticeAddress),
  };
}

/**
 * Fields from the server, checked value by value. Anything missing or invalid keeps the
 * fallback value, so a malformed response can never break the document preview.
 */
export function coerceNdaFields(raw: unknown, fallback: NdaFormData): NdaFormData {
  if (!isObject(raw)) return fallback;
  return {
    purpose: str(raw.purpose, fallback.purpose),
    effectiveDate: isoDate(raw.effectiveDate, fallback.effectiveDate),
    mndaTerm: oneOf(raw.mndaTerm, ["expires", "untilTerminated"] as const, fallback.mndaTerm),
    mndaTermYears: years(raw.mndaTermYears, fallback.mndaTermYears),
    confidentialityTerm: oneOf(raw.confidentialityTerm, ["years", "perpetuity"] as const, fallback.confidentialityTerm),
    confidentialityTermYears: years(raw.confidentialityTermYears, fallback.confidentialityTermYears),
    governingLaw: str(raw.governingLaw, fallback.governingLaw),
    jurisdiction: str(raw.jurisdiction, fallback.jurisdiction),
    modifications: str(raw.modifications, fallback.modifications),
    party1: coerceParty(raw.party1, fallback.party1),
    party2: coerceParty(raw.party2, fallback.party2),
  };
}
