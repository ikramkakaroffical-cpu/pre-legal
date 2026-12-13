"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/SessionProvider";

/** Shows its children only to signed-in users; sends everyone else to the sign-in page. */
export default function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { session } = useSession();

  useEffect(() => {
    if (session.status === "signedOut") router.replace("/login/");
  }, [session.status, router]);

  if (session.status !== "signedIn") {
    return (
      <div role="status" className="flex flex-1 items-center justify-center p-8 text-sm text-muted">
        Loading…
      </div>
    );
  }
  return <>{children}</>;
}
