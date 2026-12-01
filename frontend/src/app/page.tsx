import { readFileSync } from "node:fs";
import path from "node:path";
import AppHeader from "@/components/AppHeader";
import AuthGate from "@/components/AuthGate";
import NdaBuilder from "@/components/NdaBuilder";
import { prepareStandardTerms } from "@/lib/nda";

// The Standard Terms come from the shared templates dataset at the repo root.
// Read once at build time, so the page is fully static.
const standardTerms = prepareStandardTerms(
  readFileSync(path.join(process.cwd(), "..", "templates", "Mutual-NDA.md"), "utf-8"),
);

export default function Home() {
  return (
    <AuthGate>
      <div className="flex min-h-full flex-col bg-slate-100 print:bg-white">
        <AppHeader />
        <main className="flex-1">
          <NdaBuilder standardTerms={standardTerms} />
        </main>
      </div>
    </AuthGate>
  );
}
