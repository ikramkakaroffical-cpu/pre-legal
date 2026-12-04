"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import DocumentPanel from "@/components/DocumentPanel";
import NdaChat from "@/components/NdaChat";
import NdaChecklist from "@/components/NdaChecklist";
import {
  NDA_FIRST_QUESTION,
  coerceNdaFields,
  localMessage,
  markAllLocal,
  newMessage,
  selectionGreeting,
  toApiMessages,
  type UiMessage,
} from "@/lib/chat";
import { describeError, sendChat, sendDocumentChat, sendSelect } from "@/lib/chatApi";
import { checklistSteps, coerceConfirmed, type ChecklistStep } from "@/lib/checklist";
import {
  MUTUAL_NDA,
  buildDocumentMarkdown,
  coerceDocumentFields,
  documentFileName,
  documentSteps,
  emptyDocumentFields,
  firstQuestion,
  isBlankDocument,
  type DocumentFields,
  type DocumentSpec,
} from "@/lib/documents";
import { draftTitle, saveDraft, type DraftSummary, type RestoredDraft } from "@/lib/drafts";
import { withDraftNotice } from "@/lib/markdown";
import { buildNdaMarkdown, defaultNdaFormData, isBlankNda, ndaFileName, todayIsoDate, type NdaFormData } from "@/lib/nda";
import { useIsHydrated } from "@/lib/useIsHydrated";

type Props = {
  /** Every document Pre-Legal can draft, from templates/document-specs.json. */
  catalog: DocumentSpec[];
  /** Each document's Standard Terms as Markdown, by document id. */
  standardTerms: Record<string, string>;
  /** A saved draft to reopen exactly where it was left, or null for a new document. */
  draft: { id: number; restored: RestoredDraft } | null;
  /**
   * Called after every successful save, so "My documents" stays current. `current` is false
   * when the user had already moved on to something else before the save finished.
   */
  onSaved: (summary: DraftSummary, current: boolean) => void;
};

/** First the chat finds out which document is needed, then it fills in that document. */
type Phase = { kind: "select" } | { kind: "nda"; spec: DocumentSpec } | { kind: "document"; spec: DocumentSpec };

/** Everything that is saved for a draft. */
type Snapshot = {
  spec: DocumentSpec;
  messages: UiMessage[];
  ndaData: NdaFormData;
  docFields: DocumentFields;
  confirmed: ReadonlySet<string>;
};

type SaveStatus = "idle" | "saving" | "saved" | "error";

/** What the screen shows for the chosen document. */
type View = { name: string; markdown: string | null; fileName: string; steps: ChecklistStep[] };

const phaseFor = (spec: DocumentSpec): Phase =>
  spec.id === MUTUAL_NDA ? { kind: "nda", spec } : { kind: "document", spec };

/** The document on the left (with download buttons), the chat with the assistant on the right. */
export default function DocumentWorkspace({ catalog, standardTerms, draft, onSaved }: Props) {
  const greeting = useMemo(() => selectionGreeting(catalog.map((doc) => doc.name)), [catalog]);
  const restored = draft?.restored;
  const [phase, setPhase] = useState<Phase>(restored ? phaseFor(restored.spec) : { kind: "select" });
  const [messages, setMessages] = useState<UiMessage[]>(() => restored?.messages ?? [localMessage(greeting)]);
  const [ndaData, setNdaData] = useState<NdaFormData>(restored?.ndaData ?? defaultNdaFormData);
  const [docFields, setDocFields] = useState<DocumentFields>(restored?.docFields ?? emptyDocumentFields());
  // Fields the assistant has set or confirmed so far, for ticking off the checklist.
  const [confirmed, setConfirmed] = useState<ReadonlySet<string>>(() => new Set(restored?.confirmed));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(draft ? "saved" : "idle");
  const requestRef = useRef<AbortController | null>(null);
  // The saved draft this screen writes to; null until the first save creates one.
  const draftIdRef = useRef<number | null>(draft?.id ?? null);
  // Saves run one after another, so the first save's new id is used by the next one.
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  // Bumped by "Start over", so a save still running for the old document is ignored.
  const generationRef = useRef(0);
  // Text typed before React takes over the page would be lost,
  // so the chat and buttons stay locked until then (usually a split second).
  const ready = useIsHydrated();

  // Leaving this screen (New document, opening another draft, signing out): stop a request
  // that's still running, and let a save still in flight know this screen is gone.
  useEffect(
    () => () => {
      requestRef.current?.abort();
      generationRef.current += 1;
    },
    [],
  );

  // Default the NDA's Effective Date to today. This runs in the browser only, after the
  // page loads, so the prerendered HTML doesn't bake in the date the site was built.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off, browser-only default
    setNdaData((d) => (d.effectiveDate ? d : { ...d, effectiveDate: todayIsoDate() }));
  }, []);

  /** Save the draft to "My documents" (once it has some content). */
  function persist(snapshot: Snapshot) {
    const { spec } = snapshot;
    const isNda = spec.id === MUTUAL_NDA;
    if (isNda ? isBlankNda(snapshot.ndaData, todayIsoDate()) : isBlankDocument(snapshot.docFields)) return;

    const companies = isNda
      ? [snapshot.ndaData.party1.company, snapshot.ndaData.party2.company]
      : spec.parties.map((party) => snapshot.docFields.parties[party.key]?.company ?? "");
    const state = {
      version: 1 as const,
      documentId: spec.id,
      messages: snapshot.messages,
      ...(isNda ? { ndaData: snapshot.ndaData } : { docFields: snapshot.docFields }),
      confirmed: [...snapshot.confirmed],
    };
    const generation = generationRef.current;
    setSaveStatus("saving");
    saveQueueRef.current = saveQueueRef.current.then(async () => {
      if (generation !== generationRef.current) return; // Start over or left before it began
      try {
        const summary = await saveDraft(draftIdRef.current, spec.id, draftTitle(spec, companies), state);
        // If the user moved on meanwhile, the draft is still saved and listed, but this
        // screen no longer belongs to it.
        const stillHere = generation === generationRef.current;
        if (stillHere) {
          draftIdRef.current = summary.id;
          setSaveStatus("saved");
        }
        onSaved(summary, stillHere);
      } catch {
        if (generation === generationRef.current) setSaveStatus("error");
      }
    });
  }

  /** Send the conversation so far to the right place for the current phase, then apply the answer. */
  async function ask(history: UiMessage[], signal: AbortSignal) {
    const today = todayIsoDate();
    const apiMessages = toApiMessages(history);

    if (phase.kind === "select") {
      const result = await sendSelect({ messages: apiMessages, today }, signal);
      const spec = catalog.find((doc) => doc.id === result.documentId);
      if (!spec) return setMessages([...history, newMessage("assistant", result.reply)]);
      // The chosen document's chat starts fresh: earlier messages stay on screen but aren't sent.
      const question = spec.id === MUTUAL_NDA ? NDA_FIRST_QUESTION : firstQuestion(spec);
      setMessages([...markAllLocal(history), localMessage(result.reply), localMessage(question)]);
      setPhase(phaseFor(spec));
      return;
    }

    // Input is locked while waiting, so the values from this render are the latest ones.
    const { spec } = phase;
    let nextNda = ndaData;
    let nextFields = docFields;
    let reply: string;
    let newlyConfirmed: unknown;
    if (phase.kind === "nda") {
      const result = await sendChat({ messages: apiMessages, fields: ndaData, today }, signal);
      nextNda = coerceNdaFields(result.fields, ndaData);
      ({ reply, confirmed: newlyConfirmed } = result);
    } else {
      const result = await sendDocumentChat(spec.id, { messages: apiMessages, fields: docFields, today }, signal);
      nextFields = coerceDocumentFields(spec, result.fields, docFields);
      ({ reply, confirmed: newlyConfirmed } = result);
    }
    const nextMessages = [...history, newMessage("assistant", reply)];
    const nextConfirmed = new Set([...confirmed, ...coerceConfirmed(newlyConfirmed)]);
    setNdaData(nextNda);
    setDocFields(nextFields);
    setMessages(nextMessages);
    setConfirmed(nextConfirmed);
    persist({ spec, messages: nextMessages, ndaData: nextNda, docFields: nextFields, confirmed: nextConfirmed });
  }

  async function deliver(history: UiMessage[]) {
    const request = new AbortController();
    requestRef.current = request;
    setPending(true);
    setError(null);
    try {
      await ask(history, request.signal);
    } catch (err) {
      if (!request.signal.aborted) setError(describeError(err));
    } finally {
      if (!request.signal.aborted) setPending(false);
    }
  }

  function handleSend(text: string) {
    const history = [...messages, newMessage("user", text)];
    setMessages(history);
    void deliver(history);
  }

  // The failed message is still in the list, so retrying just sends the same conversation again.
  const handleRetry = () => void deliver(messages);

  /** Back to choosing a document. The next save creates a new draft; the old one stays saved. */
  function startOver() {
    requestRef.current?.abort();
    generationRef.current += 1;
    draftIdRef.current = null;
    setPhase({ kind: "select" });
    setMessages([localMessage(greeting)]);
    setNdaData({ ...defaultNdaFormData, effectiveDate: todayIsoDate() });
    setDocFields(emptyDocumentFields());
    setConfirmed(new Set());
    setPending(false);
    setError(null);
    setSaveStatus("idle");
  }

  let view: View | null = null;
  if (phase.kind === "nda") {
    view = {
      name: phase.spec.name,
      // The document area stays empty until the assistant fills in the first detail.
      markdown: isBlankNda(ndaData, todayIsoDate())
        ? null
        : withDraftNotice(buildNdaMarkdown(ndaData, standardTerms[MUTUAL_NDA])),
      fileName: ndaFileName(ndaData),
      steps: checklistSteps(ndaData, confirmed),
    };
  } else if (phase.kind === "document") {
    const { spec } = phase;
    view = {
      name: spec.name,
      markdown: isBlankDocument(docFields)
        ? null
        : withDraftNotice(buildDocumentMarkdown(spec, docFields, standardTerms[spec.id])),
      fileName: documentFileName(spec, docFields),
      steps: documentSteps(spec, docFields, confirmed),
    };
  }

  const saveLabel = { idle: "", saving: "Saving…", saved: "Saved to My documents", error: "Couldn't save. It will retry after your next answer." }[saveStatus];

  // Wide screens: document on the left, chat on the right taking a bit more than half the width.
  // Small screens: chat first, document below it.
  return (
    <div className="grid w-full gap-6 p-4 lg:grid-cols-[minmax(0,9fr)_minmax(0,11fr)] lg:p-6 print:block print:p-0">
      <section className="order-2 min-w-0 lg:order-1">
        <DocumentPanel
          emptyTitle={view ? `Your ${view.name} will appear here` : "Your document will appear here"}
          markdown={view?.markdown ?? null}
          fileName={view?.fileName ?? "document.md"}
          disabled={!ready}
        />
      </section>

      <aside className="order-1 print:hidden lg:sticky lg:top-6 lg:order-2 lg:h-[calc(100vh-3rem)] lg:self-start">
        <div className="flex h-full flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 lg:p-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold text-navy">Draft with AI</h2>
              <p role="status" aria-live="polite" className={`mt-0.5 h-5 text-sm ${saveStatus === "error" ? "text-red-700" : "text-muted"}`}>
                {saveLabel}
              </p>
            </div>
            {phase.kind !== "select" && (
              <button
                type="button"
                onClick={startOver}
                className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Start over
              </button>
            )}
          </div>
          <p className="mb-4 mt-1 text-base text-slate-500">
            {view
              ? `Drafting your ${view.name}. Answer each question; it builds itself as you go.`
              : "Tell the assistant which document you need."}
          </p>
          {view && <NdaChecklist steps={view.steps} />}
          <NdaChat
            messages={messages}
            pending={pending}
            error={error}
            disabled={!ready}
            onSend={handleSend}
            onRetry={handleRetry}
          />
        </div>
      </aside>
    </div>
  );
}
