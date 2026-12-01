"use client";

import { signOut } from "@/lib/auth";
import { notifyAuthChange } from "@/lib/useAuthStatus";

/** Top bar of the signed-in app. Signing out makes AuthGate send the user to the login page. */
export default function AppHeader() {
  function handleSignOut() {
    signOut(window.localStorage);
    notifyAuthChange();
  }

  return (
    <header className="border-b border-slate-200 bg-white print:hidden">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-4">
        <span className="text-lg font-bold text-navy">Pre-Legal</span>
        <span className="text-sm text-slate-500">Mutual NDA Creator</span>
        <button
          type="button"
          onClick={handleSignOut}
          className="ml-auto rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          Sign out
        </button>
      </div>
    </header>
  );
}
