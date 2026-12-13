"use client";

import type { DraftSummary } from "@/lib/drafts";

type Props = {
  email: string;
  drafts: DraftSummary[] | null; // null while loading
  activeId: number | null;
  /** Document names by id, e.g. "pilot-agreement" -> "Pilot Agreement". */
  documentNames: Record<string, string>;
  onNew: () => void;
  onOpen: (id: number) => void;
  onDelete: (draft: DraftSummary) => void;
  onSignOut: () => void;
};

/** "2026-12-04T09:15:02.123Z" -> "Dec 4, 9:15 AM" in the user's time zone. */
function formatUpdated(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/** The app's left sidebar: new document, the user's saved documents, and the account. */
export default function Sidebar({ email, drafts, activeId, documentNames, onNew, onOpen, onDelete, onSignOut }: Props) {
  return (
    <nav
      aria-label="Main"
      className="flex shrink-0 flex-col border-b border-slate-200 bg-white lg:sticky lg:top-0 lg:h-screen lg:w-72 lg:border-b-0 lg:border-r print:hidden"
    >
      <div className="flex items-center justify-between gap-3 px-5 py-4 lg:block lg:px-5 lg:pt-6">
        <p className="text-xl font-bold text-navy">
          Pre-Legal<span className="text-accent">.</span>
        </p>
        <button
          type="button"
          onClick={onNew}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 lg:mt-6 lg:w-full lg:py-2.5"
        >
          + New document
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 lg:pt-4">
        <h2 className="px-2 text-xs font-semibold uppercase tracking-wider text-slate-400">My documents</h2>
        {drafts === null ? (
          <p className="px-2 py-3 text-sm text-muted">Loading…</p>
        ) : drafts.length === 0 ? (
          <p className="px-2 py-3 text-sm text-muted">No documents yet. They are saved here automatically as you draft.</p>
        ) : (
          <ul aria-label="My documents" className="mt-2 max-h-48 space-y-1 overflow-y-auto lg:max-h-none">
            {drafts.map((draft) => {
              const active = draft.id === activeId;
              return (
                <li key={draft.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => onOpen(draft.id)}
                    aria-current={active ? "page" : undefined}
                    className={`block w-full rounded-lg py-2 pl-3 pr-9 text-left transition ${
                      active ? "bg-primary/10" : "hover:bg-slate-100"
                    }`}
                  >
                    <span className={`block truncate text-sm font-medium ${active ? "text-primary" : "text-slate-800"}`}>
                      {draft.title}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {documentNames[draft.documentType] ?? "Document"} · {formatUpdated(draft.updatedAt)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(draft)}
                    aria-label={`Delete ${draft.title}`}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 opacity-0 transition hover:bg-slate-200 hover:text-red-700 focus:opacity-100 group-hover:opacity-100"
                  >
                    <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
                      <path d="M7 2h6l1 2h4v2H2V4h4l1-2Zm-3 6h12l-1 10H5L4 8Z" />
                    </svg>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-4">
        <span className="min-w-0 truncate text-sm text-slate-600" title={email}>
          {email}
        </span>
        <button
          type="button"
          onClick={onSignOut}
          className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Sign out
        </button>
      </div>
    </nav>
  );
}
