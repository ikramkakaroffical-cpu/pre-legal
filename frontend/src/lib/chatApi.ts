/** The only code that talks to the chat API. */

import type { ApiMessage } from "@/lib/chat";
import type { NdaFormData } from "@/lib/nda";

export type ChatRequest = { messages: ApiMessage[]; fields: NdaFormData; today: string };
/** `fields` and `confirmed` are unchecked here; run them through coerceNdaFields / coerceConfirmed. */
export type ChatReply = { reply: string; fields: unknown; updated: string[]; confirmed: unknown };

export class ChatApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ChatApiError";
  }
}

const GENERIC_ERROR = "Something went wrong. Please try again.";
const NETWORK_ERROR = "Couldn't reach the server. Check your connection and try again.";

export async function sendChat(body: ChatRequest, signal?: AbortSignal): Promise<ChatReply> {
  let response: Response;
  try {
    // Relative URL: in production FastAPI serves this page and the API from the same address.
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ChatApiError(NETWORK_ERROR, 0);
  }

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    // The backend sends {"detail": "<message for the user>"}; validation errors send a list instead.
    const detail = (data as { detail?: unknown } | null)?.detail;
    throw new ChatApiError(typeof detail === "string" ? detail : GENERIC_ERROR, response.status);
  }
  const reply = data as Partial<ChatReply> | null;
  if (typeof reply?.reply !== "string") throw new ChatApiError(GENERIC_ERROR, response.status);
  return { reply: reply.reply, fields: reply.fields, updated: reply.updated ?? [], confirmed: reply.confirmed };
}

/** The message to show the user for any error thrown while chatting. */
export function describeError(error: unknown): string {
  return error instanceof ChatApiError ? error.message : GENERIC_ERROR;
}
