"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import DocumentWorkspace from "@/components/DocumentWorkspace";
import { useSession } from "@/components/SessionProvider";
import Sidebar from "@/components/Sidebar";
import { describeError } from "@/lib/api";
import type { DocumentSpec } from "@/lib/documents";
import { deleteDraft, getDraftState, listDrafts, restoreState, type DraftSummary, type RestoredDraft } from "@/lib/drafts";

type Props = { catalog: DocumentSpec[]; standardTerms: Record<string, string> };

/** The signed-in app: the sidebar with "My documents", and the drafting workspace. */
export default function AppShell({ catalog, standardTerms }: Props) {
  const { session, signOut } = useSession();
  const [drafts, setDrafts] = useState<DraftSummary[] | null>(null);
  const [active, setActive] = useState<{ id: number; restored: RestoredDraft } | null>(null);
  // Highlighted in the sidebar; also set when a new document is saved for the first time.
  const [activeId, setActiveId] = useState<number | null>(null);
  // A new key remounts the workspace, so it starts fresh or from the opened draft.
  const [workspaceKey, setWorkspaceKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const openRequestRef = useRef(0);

  const documentNames = useMemo(() => Object.fromEntries(catalog.map((doc) => [doc.id, doc.name])), [catalog]);

  useEffect(() => {
    listDrafts()
      .then(setDrafts)
      .catch((err) => {
        setDrafts([]);
        setNotice(describeError(err));
      });
  }, []);

  const handleSaved = useCallback((summary: DraftSummary, current: boolean) => {
    if (current) setActiveId(summary.id);
    // Newest first: the saved draft moves to the top.
    setDrafts((current) => [summary, ...(current ?? []).filter((d) => d.id !== summary.id)]);
  }, []);

  function startNew() {
    openRequestRef.current += 1; // a document still loading won't replace the new one
    setActive(null);
    setActiveId(null);
    setNotice(null);
    setWorkspaceKey((k) => k + 1);
  }

  async function open(id: number) {
    setNotice(null);
    // Only the last document clicked opens, even if an earlier click's answer arrives later.
    const request = ++openRequestRef.current;
    try {
      const state = await getDraftState(id);
      if (request !== openRequestRef.current) return;
      const restored = restoreState(state, catalog);
      if (!restored) throw new Error("unreadable draft");
      setActive({ id, restored });
      setActiveId(id);
      setWorkspaceKey((k) => k + 1);
    } catch (err) {
      setNotice(err instanceof Error && err.message === "unreadable draft" ? "That document couldn't be opened." : describeError(err));
    }
  }

  async function remove(draft: DraftSummary) {
    if (!window.confirm(`Delete "${draft.title}"? This can't be undone.`)) return;
    try {
      await deleteDraft(draft.id);
      setDrafts((current) => (current ?? []).filter((d) => d.id !== draft.id));
      if (draft.id === activeId) startNew();
    } catch (err) {
      setNotice(describeError(err));
    }
  }

  if (session.status !== "signedIn") return null; // AuthGate shows the loading state

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 lg:flex-row print:block print:bg-white">
      <Sidebar
        email={session.email}
        drafts={drafts}
        activeId={activeId}
        documentNames={documentNames}
        onNew={startNew}
        onOpen={(id) => void open(id)}
        onDelete={(draft) => void remove(draft)}
        onSignOut={() => void signOut()}
      />
      <main className="min-w-0 flex-1">
        {notice && (
          <p role="alert" className="mx-4 mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 lg:mx-6 lg:mt-6">
            {notice}
          </p>
        )}
        <DocumentWorkspace
          key={workspaceKey}
          catalog={catalog}
          standardTerms={standardTerms}
          draft={active}
          onSaved={handleSaved}
        />
      </main>
    </div>
  );
}
