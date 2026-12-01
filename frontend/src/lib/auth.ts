/**
 * Prototype sign-in. There is no real authentication yet: signing in only sets a
 * flag in the browser's storage. Only the flag is stored, never the email or password.
 * When real auth arrives, this file and LoginForm are the parts to replace.
 */

export const AUTH_STORAGE_KEY = "pre-legal.signed-in";

/** The bits of the browser's Storage API we use, so tests can pass a fake. */
export type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Prototype rule: any non-blank email and any non-empty password are accepted. */
export function isLoginInputValid(email: string, password: string): boolean {
  return email.trim() !== "" && password !== "";
}

export function signIn(store: KeyValueStore): void {
  store.setItem(AUTH_STORAGE_KEY, "1");
}

export function signOut(store: KeyValueStore): void {
  store.removeItem(AUTH_STORAGE_KEY);
}

/** True only when the flag is set. Blocked or broken storage counts as signed out. */
export function isSignedIn(store: KeyValueStore): boolean {
  try {
    return store.getItem(AUTH_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}
