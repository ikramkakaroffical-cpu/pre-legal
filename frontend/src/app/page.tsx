import { readFileSync } from "node:fs";
import path from "node:path";
import AppHeader from "@/components/AppHeader";
import AuthGate from "@/components/AuthGate";
import DocumentWorkspace from "@/components/DocumentWorkspace";
import type { DocumentSpec } from "@/lib/documents";
import { prepareStandardTerms } from "@/lib/markdown";

// Everything comes from the shared templates dataset at the repo root, read once at
// build time, so the page is fully static.
const templatesDir = path.join(process.cwd(), "..", "templates");
const read = (file: string) => readFileSync(path.join(templatesDir, file), "utf-8");

const catalog: DocumentSpec[] = JSON.parse(read("document-specs.json")).documents;
const standardTerms = Object.fromEntries(catalog.map((doc) => [doc.id, prepareStandardTerms(read(doc.file))]));

export default function Home() {
  return (
    <AuthGate>
      <div className="flex min-h-full flex-col bg-slate-100 print:bg-white">
        <AppHeader />
        <main className="flex-1">
          <DocumentWorkspace catalog={catalog} standardTerms={standardTerms} />
        </main>
      </div>
    </AuthGate>
  );
}
