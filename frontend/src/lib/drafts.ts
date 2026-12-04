/**
 * "My documents": the user's saved drafts.
 *
 * After every answer the whole screen is saved (document type, chat, details, checklist
 * progress), so opening a draft puts the user back exactly where they left off.
 */

import { apiRequest } from "./api";
import { coerceConfirmed } from "./checklist";
import { coerceNdaFields, type UiMessage } from "./chat";
import { coerceDocumentFields, emptyDocumentFields, type DocumentFields, type DocumentSpec } from "./documents";
import { defaultNdaFormData, type NdaFormData } from "./nda";

export type DraftSummary = { id: number; documentType: string; title: string; updatedAt: string };

/** What is saved for a draft. */
export type SavedState = {
  version: 1;
  documentId: string;
  messages: UiMessage[];
  ndaData?: NdaFormData;
  docFields?: DocumentFields;
  confirmed: string[];
};

/** A saved draft, checked and ready to put back on screen. */
export type RestoredDraft = {
  spec: DocumentSpec;
  messages: UiMessage[];
  ndaData: NdaFormData;
  docFields: DocumentFields;
  confirmed: string[];
};

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);

function coerceSummary(raw: unknown): DraftSummary | null {
  if (!isObject(raw)) return null;
  const { id, documentType, title, updatedAt } = raw;
  return typeof id === "number" && typeof documentType === "string" && typeof title === "string" && typeof updatedAt === "string"
    ? { id, documentType, title, updatedAt }
    : null;
}

function coerceMessages(raw: unknown): UiMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((m): UiMessage[] =>
    isObject(m) && typeof m.id === "string" && (m.role === "user" || m.role === "assistant") && typeof m.content === "string"
      ? [{ id: m.id, role: m.role, content: m.content, ...(m.local === true ? { local: true } : {}) }]
      : [],
  );
}

/** Check a saved state against the catalog. Null if it can't be shown (e.g. unknown document). */
export function restoreState(raw: unknown, catalog: DocumentSpec[]): RestoredDraft | null {
  if (!isObject(raw)) return null;
  const spec = catalog.find((doc) => doc.id === raw.documentId);
  if (!spec) return null;
  return {
    spec,
    messages: coerceMessages(raw.messages),
    ndaData: coerceNdaFields(raw.ndaData, defaultNdaFormData),
    docFields: coerceDocumentFields(spec, raw.docFields, emptyDocumentFields()),
    confirmed: coerceConfirmed(raw.confirmed),
  };
}

/** A short, readable name for the list, e.g. "Pilot · Acme, Inc. & Globex". */
export function draftTitle(spec: DocumentSpec, companies: string[]): string {
  const names = companies.map((c) => c.trim()).filter(Boolean);
  return (names.length ? `${spec.shortName} · ${names.join(" & ")}` : spec.name).slice(0, 200);
}

export async function listDrafts(): Promise<DraftSummary[]> {
  const data = await apiRequest("GET", "/api/drafts");
  return Array.isArray(data) ? data.flatMap((d) => coerceSummary(d) ?? []) : [];
}

export async function getDraftState(id: number): Promise<unknown> {
  const data = await apiRequest("GET", `/api/drafts/${id}`);
  return isObject(data) ? data.state : null;
}

/** Create the draft (id null) or update it. Returns its summary. */
export async function saveDraft(id: number | null, documentType: string, title: string, state: SavedState): Promise<DraftSummary> {
  const body = { documentType, title, state };
  const data = await apiRequest(id === null ? "POST" : "PUT", id === null ? "/api/drafts" : `/api/drafts/${id}`, body);
  const summary = coerceSummary(data);
  if (!summary) throw new Error("The server's answer had no draft.");
  return summary;
}

export async function deleteDraft(id: number): Promise<void> {
  await apiRequest("DELETE", `/api/drafts/${id}`);
}
