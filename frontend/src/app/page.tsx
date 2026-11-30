import { readFileSync } from "node:fs";
import path from "node:path";
import NdaBuilder from "@/components/NdaBuilder";
import { prepareStandardTerms } from "@/lib/nda";

// The Standard Terms come from the shared templates dataset at the repo root.
// Read once at build time, so the page is fully static.
const standardTerms = prepareStandardTerms(
  readFileSync(path.join(process.cwd(), "..", "templates", "Mutual-NDA.md"), "utf-8"),
);

export default function Home() {
  return (
    <div className="flex min-h-full flex-col bg-slate-100 print:bg-white">
      <header className="border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-7xl items-baseline gap-3 px-4 py-4">
          <span className="text-lg font-bold text-slate-900">Pre-Legal</span>
          <span className="text-sm text-slate-500">Mutual NDA Creator</span>
        </div>
      </header>
      <main className="flex-1">
        <NdaBuilder standardTerms={standardTerms} />
      </main>
    </div>
  );
}
