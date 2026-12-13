import { readFileSync } from "node:fs";
import path from "node:path";
import AppShell from "@/components/AppShell";
import AuthGate from "@/components/AuthGate";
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
      <AppShell catalog={catalog} standardTerms={standardTerms} />
    </AuthGate>
  );
}
