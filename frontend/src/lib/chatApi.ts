/** The only code that talks to the chat API. */

import { ApiError, GENERIC_ERROR, apiRequest } from "./api";
import type { ApiMessage } from "@/lib/chat";
import type { DocumentFields } from "@/lib/documents";
import type { NdaFormData } from "@/lib/nda";

export type ChatRequest = { messages: ApiMessage[]; fields: NdaFormData; today: string };
/** `fields` and `confirmed` are unchecked here; run them through coerceNdaFields / coerceConfirmed. */
export type ChatReply = { reply: string; fields: unknown; updated: string[]; confirmed: unknown };

export type SelectRequest = { messages: ApiMessage[]; today: string };
/** `documentId` is unchecked here; look it up in the catalog before use. */
export type SelectReply = { reply: string; documentId: unknown };

export type DocumentChatRequest = { messages: ApiMessage[]; fields: DocumentFields; today: string };
/** `fields` and `confirmed` are unchecked here; run them through coerceDocumentFields / coerceConfirmed. */
export type DocumentChatReply = { reply: string; fields: unknown; confirmed: unknown };

// Kept under their old names so existing imports keep working.
export { ApiError as ChatApiError, describeError } from "./api";

/** POST JSON and return the answer, which must at least have a text `reply`. */
async function post(url: string, body: unknown, signal?: AbortSignal): Promise<{ reply: string } & Record<string, unknown>> {
  const reply = (await apiRequest("POST", url, body, signal)) as Record<string, unknown> | null;
  if (typeof reply?.reply !== "string") throw new ApiError(GENERIC_ERROR, 200);
  return reply as { reply: string } & Record<string, unknown>;
}

/** One Mutual NDA chat turn. */
export async function sendChat(body: ChatRequest, signal?: AbortSignal): Promise<ChatReply> {
  const reply = await post("/api/chat", body, signal);
  const updated = Array.isArray(reply.updated) ? (reply.updated as string[]) : [];
  return { reply: reply.reply, fields: reply.fields, updated, confirmed: reply.confirmed };
}

/** One turn of finding out which document the user wants. */
export async function sendSelect(body: SelectRequest, signal?: AbortSignal): Promise<SelectReply> {
  const reply = await post("/api/select", body, signal);
  return { reply: reply.reply, documentId: reply.documentId };
}

/** One chat turn for any document except the Mutual NDA. */
export async function sendDocumentChat(
  documentId: string,
  body: DocumentChatRequest,
  signal?: AbortSignal,
): Promise<DocumentChatReply> {
  const reply = await post(`/api/documents/${encodeURIComponent(documentId)}/chat`, body, signal);
  return { reply: reply.reply, fields: reply.fields, confirmed: reply.confirmed };
}
