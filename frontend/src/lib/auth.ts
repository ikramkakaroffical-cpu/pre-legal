/**
 * Accounts: sign up, sign in, sign out, and "who is signed in?".
 *
 * The server keeps the session in an HttpOnly cookie, so this code never sees or stores a
 * token or password; it only learns the signed-in email.
 */

import { apiRequest } from "./api";

export const MIN_PASSWORD_LENGTH = 8;

export type AuthMode = "signin" | "signup";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Checks made before asking the server. Returns a message to show, or null if fine. */
export function validateCredentials(mode: AuthMode, email: string, password: string): string | null {
  if (!email.trim() || !password) return "Enter your email and password.";
  if (mode === "signup") {
    if (!EMAIL.test(email.trim())) return "Enter a valid email address.";
    if (password.length < MIN_PASSWORD_LENGTH) return `Use a password of at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

function emailOf(data: unknown): string {
  const email = (data as { email?: unknown } | null)?.email;
  if (typeof email !== "string") throw new Error("The server's answer had no email.");
  return email;
}

/** The signed-in email, or null if nobody is signed in (or the server can't be reached). */
export async function fetchAccount(): Promise<string | null> {
  try {
    return emailOf(await apiRequest("GET", "/api/auth/me"));
  } catch {
    return null;
  }
}

/** Create an account and sign in. Returns the email; throws ApiError with a message to show. */
export async function signUp(email: string, password: string): Promise<string> {
  return emailOf(await apiRequest("POST", "/api/auth/signup", { email: email.trim(), password }));
}

/** Sign in. Returns the email; throws ApiError with a message to show. */
export async function signIn(email: string, password: string): Promise<string> {
  return emailOf(await apiRequest("POST", "/api/auth/signin", { email: email.trim(), password }));
}

/** Sign out. Never throws: if the server can't be reached the user is still signed out here. */
export async function signOut(): Promise<void> {
  await apiRequest("POST", "/api/auth/signout").catch(() => undefined);
}
