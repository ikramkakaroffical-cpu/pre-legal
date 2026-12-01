"use client";

import { useSyncExternalStore } from "react";
import { isSignedIn } from "@/lib/auth";

const AUTH_CHANGE_EVENT = "pre-legal:auth-change";

/** "unknown" in the prerendered HTML and while hydrating; then the real answer. */
export type AuthStatus = "unknown" | "signedIn" | "signedOut";

/** Tell components in this tab that the sign-in flag changed. */
export function notifyAuthChange(): void {
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(AUTH_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange); // sign-in or sign-out in another tab
  return () => {
    window.removeEventListener(AUTH_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function currentStatus(): AuthStatus {
  try {
    return isSignedIn(window.localStorage) ? "signedIn" : "signedOut";
  } catch {
    return "signedOut"; // localStorage itself can throw when storage is blocked
  }
}

export function useAuthStatus(): AuthStatus {
  return useSyncExternalStore(subscribe, currentStatus, () => "unknown");
}
