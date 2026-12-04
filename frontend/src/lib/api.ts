/** The one place that calls the backend: JSON in and out, with friendly error messages. */

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const GENERIC_ERROR = "Something went wrong. Please try again.";

/** Fired on the window when an API call finds the user is no longer signed in. */
export const SESSION_ENDED_EVENT = "pre-legal:session-ended";
const NETWORK_ERROR = "Couldn't reach the server. Check your connection and try again.";

/**
 * Call the API and return the JSON answer (null for an empty one). Throws ApiError with a
 * message fit to show the user. Relative URLs: FastAPI serves this site and the API together.
 */
export async function apiRequest(method: string, url: string, body?: unknown, signal?: AbortSignal): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin", // sends the session cookie
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(NETWORK_ERROR, 0);
  }

  const data: unknown = await response.json().catch(() => null);
  // The session has ended (e.g. the server restarted and its database was reset).
  // Sign-in and "who am I?" answer 401 as part of their normal job, so they don't count.
  if (response.status === 401 && !url.startsWith("/api/auth/") && typeof window !== "undefined") {
    window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
  }
  if (!response.ok) {
    // The backend sends {"detail": "<message for the user>"}; validation errors send a list instead.
    const detail = (data as { detail?: unknown } | null)?.detail;
    throw new ApiError(typeof detail === "string" ? detail : GENERIC_ERROR, response.status);
  }
  return data;
}

/** The message to show the user for any error thrown by an API call. */
export function describeError(error: unknown): string {
  return error instanceof ApiError ? error.message : GENERIC_ERROR;
}
