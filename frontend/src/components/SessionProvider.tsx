"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { SESSION_ENDED_EVENT } from "@/lib/api";
import { fetchAccount, signOut as signOutOnServer } from "@/lib/auth";

/** "loading" until the server has said whether anyone is signed in. */
export type Session =
  | { status: "loading" }
  | { status: "signedIn"; email: string }
  | { status: "signedOut" };

type SessionContext = {
  session: Session;
  /** Call after a successful sign in or sign up. */
  signedIn: (email: string) => void;
  signOut: () => Promise<void>;
};

const Context = createContext<SessionContext | null>(null);

/** Asks the server once who is signed in, and shares the answer with every page. */
export default function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({ status: "loading" });

  useEffect(() => {
    let active = true;
    void fetchAccount().then((email) => {
      if (active) setSession(email ? { status: "signedIn", email } : { status: "signedOut" });
    });
    // Any API call that finds the session gone signs the user out here too; AuthGate then
    // sends them to the sign-in page.
    const ended = () => setSession({ status: "signedOut" });
    window.addEventListener(SESSION_ENDED_EVENT, ended);
    return () => {
      active = false;
      window.removeEventListener(SESSION_ENDED_EVENT, ended);
    };
  }, []);

  const signedIn = useCallback((email: string) => setSession({ status: "signedIn", email }), []);
  const signOut = useCallback(async () => {
    await signOutOnServer();
    setSession({ status: "signedOut" });
  }, []);

  const value = useMemo(() => ({ session, signedIn, signOut }), [session, signedIn, signOut]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSession(): SessionContext {
  const value = useContext(Context);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
