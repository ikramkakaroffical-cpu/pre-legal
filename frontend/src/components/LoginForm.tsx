"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { isLoginInputValid, signIn } from "@/lib/auth";
import { notifyAuthChange, useAuthStatus } from "@/lib/useAuthStatus";
import { useIsHydrated } from "@/lib/useIsHydrated";

const inputClass =
  "mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:bg-slate-50";

/** Prototype sign-in form: any email and password let the user in. */
export default function LoginForm() {
  const router = useRouter();
  const status = useAuthStatus();
  // Typing before React takes over would be lost, so the form stays locked until then.
  const ready = useIsHydrated();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  // Already signed in (e.g. a bookmarked /login/): go straight to the app.
  useEffect(() => {
    if (status === "signedIn") router.replace("/");
  }, [status, router]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isLoginInputValid(email, password)) {
      setError("Enter an email and a password.");
      return;
    }
    signIn(window.localStorage);
    notifyAuthChange(); // the effect above then moves the user into the app
  }

  return (
    <div className="w-full max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="h-1 bg-accent" />
      <div className="p-8">
        <p className="text-sm font-bold text-primary">Pre-Legal</p>
        <h1 className="mt-1 text-2xl font-semibold text-navy">Sign in</h1>
        <p className="mt-2 text-sm text-muted">Prototype only: any email and password will work.</p>

        <form noValidate onSubmit={handleSubmit} className="mt-6 space-y-4">
          <fieldset disabled={!ready} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <button
              type="submit"
              className="w-full rounded-md bg-secondary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
            >
              Sign in
            </button>
          </fieldset>
        </form>
      </div>
    </div>
  );
}
