"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/SessionProvider";
import { describeError } from "@/lib/api";
import { MIN_PASSWORD_LENGTH, signIn, signUp, validateCredentials, type AuthMode } from "@/lib/auth";
import { useIsHydrated } from "@/lib/useIsHydrated";

const inputClass =
  "mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:bg-slate-50";

const COPY = {
  signin: {
    heading: "Sign in",
    intro: "Welcome back. Sign in to see your documents.",
    button: "Sign in",
    busy: "Signing in…",
    switchText: "New to Pre-Legal?",
    switchLink: "Create an account",
    switchHref: "/signup/",
  },
  signup: {
    heading: "Create your account",
    intro: "Draft your first legal document in minutes. It's free.",
    button: "Create account",
    busy: "Creating account…",
    switchText: "Already have an account?",
    switchLink: "Sign in",
    switchHref: "/login/",
  },
} as const;

/** The sign-in and sign-up form. On success the user goes straight into the app. */
export default function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const { session, signedIn } = useSession();
  // Typing before React takes over would be lost, so the form stays locked until then.
  const ready = useIsHydrated();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const copy = COPY[mode];

  // Already signed in (e.g. a bookmarked /login/): go straight to the app.
  useEffect(() => {
    if (session.status === "signedIn") router.replace("/");
  }, [session.status, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = validateCredentials(mode, email, password);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      signedIn(await (mode === "signup" ? signUp : signIn)(email, password)); // the effect above moves into the app
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-sm">
      <h1 className="text-3xl font-semibold tracking-tight text-navy">{copy.heading}</h1>
      <p className="mt-2 text-base text-slate-500">{copy.intro}</p>

      <form noValidate onSubmit={handleSubmit} className="mt-8">
        <fieldset disabled={!ready || busy} className="space-y-5">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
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
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              aria-describedby={mode === "signup" ? "password-hint" : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
            {mode === "signup" && (
              <p id="password-hint" className="mt-1.5 text-sm text-slate-500">
                At least {MIN_PASSWORD_LENGTH} characters.
              </p>
            )}
          </div>
          {error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="w-full rounded-lg bg-secondary px-4 py-2.5 text-base font-semibold text-white shadow-sm transition hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
          >
            {busy ? copy.busy : copy.button}
          </button>
        </fieldset>
      </form>

      <p className="mt-8 text-sm text-slate-500">
        {copy.switchText}{" "}
        <Link href={copy.switchHref} className="font-semibold text-primary hover:underline">
          {copy.switchLink}
        </Link>
      </p>
    </div>
  );
}
