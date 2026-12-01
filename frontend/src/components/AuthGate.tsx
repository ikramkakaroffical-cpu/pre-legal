"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuthStatus } from "@/lib/useAuthStatus";

/** Shows its children only to signed-in users; sends everyone else to the login page. */
export default function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const status = useAuthStatus();

  useEffect(() => {
    if (status === "signedOut") router.replace("/login/");
  }, [status, router]);

  if (status !== "signedIn") {
    return (
      <p role="status" className="p-8 text-center text-sm text-muted">
        Loading…
      </p>
    );
  }
  return <>{children}</>;
}
