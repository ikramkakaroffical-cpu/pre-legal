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
import { buildNdaMarkdown, defaultNdaFormData, isBlankNda, ndaFileName, todayIsoDate, type NdaFormData } from "@/lib/nda";
import { useIsHydrated } from "@/lib/useIsHydrated";

type Props = {
  /** Every document Pre-Legal can draft, from templates/document-specs.json. */
  catalog: DocumentSpec[];
  /** Each document's Standard Terms as Markdown, by document id. */
  standardTerms: Record<string, string>;
};

/** First the chat finds out which document is needed, then it fills in that document. */
type Phase = { kind: "select" } | { kind: "nda"; spec: DocumentSpec } | { kind: "document"; spec: DocumentSpec };

/** What the screen shows for the chosen document. */
type View = { name: string; markdown: string | null; fileName: string; steps: ChecklistStep[] };

/** The document on the left (with download buttons), the chat with the assistant on the right. */
export default function DocumentWorkspace({ catalog, standardTerms }: Props) {
  const greeting = useMemo(() => selectionGreeting(catalog.map((doc) => doc.name)), [catalog]);
  const [phase, setPhase] = useState<Phase>({ kind: "select" });
  // Nothing is saved: refreshing the page starts a new conversation and a blank document.
  const [messages, setMessages] = useState<UiMessage[]>(() => [localMessage(greeting)]);
  const [ndaData, setNdaData] = useState<NdaFormData>(defaultNdaFormData);
  const [docFields, setDocFields] = useState<DocumentFields>(emptyDocumentFields);
  // Fields the assistant has set or confirmed so far, for ticking off the checklist.
  const [confirmed, setConfirmed] = useState<ReadonlySet<string>>(() => new Set());
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  // Text typed before React takes over the page would be lost,
  // so the chat and buttons stay locked until then (usually a split second).
  const ready = useIsHydrated();

  // Stop a request that's still running if the page is left.
  useEffect(() => () => requestRef.current?.abort(), []);

  // Default the NDA's Effective Date to today. This runs in the browser only, after the
  // page loads, so the prerendered HTML doesn't bake in the date the site was built.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off, browser-only default
    setNdaData((d) => (d.effectiveDate ? d : { ...d, effectiveDate: todayIsoDate() }));
  }, []);

  const addConfirmed = (raw: unknown) =>
    setConfirmed((current) => new Set([...current, ...coerceConfirmed(raw)]));
  const addReply = (reply: string) => setMessages((current) => [...current, newMessage("assistant", reply)]);

  /** Send the conversation so far to the right place for the current phase, then apply the answer. */
  async function ask(history: UiMessage[], signal: AbortSignal) {
    const today = todayIsoDate();
    const apiMessages = toApiMessages(history);

    if (phase.kind === "select") {
      const result = await sendSelect({ messages: apiMessages, today }, signal);
      const spec = catalog.find((doc) => doc.id === result.documentId);
      if (!spec) return addReply(result.reply);
      // The chosen document's chat starts fresh: earlier messages stay on screen but aren't sent.
      const question = spec.id === MUTUAL_NDA ? NDA_FIRST_QUESTION : firstQuestion(spec);
      setMessages((current) => [...markAllLocal(current), localMessage(result.reply), localMessage(question)]);
      setPhase(spec.id === MUTUAL_NDA ? { kind: "nda", spec } : { kind: "document", spec });
      return;
    }

    if (phase.kind === "nda") {
      const result = await sendChat({ messages: apiMessages, fields: ndaData, today }, signal);
      setNdaData((current) => coerceNdaFields(result.fields, current));
      addConfirmed(result.confirmed);
      return addReply(result.reply);
    }

    const { spec } = phase;
    const result = await sendDocumentChat(spec.id, { messages: apiMessages, fields: docFields, today }, signal);
    setDocFields((current) => coerceDocumentFields(spec, result.fields, current));
    addConfirmed(result.confirmed);
    addReply(result.reply);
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

  function startOver() {
    requestRef.current?.abort();
    setPhase({ kind: "select" });
    setMessages([localMessage(greeting)]);
    setNdaData({ ...defaultNdaFormData, effectiveDate: todayIsoDate() });
    setDocFields(emptyDocumentFields());
    setConfirmed(new Set());
    setPending(false);
    setError(null);
  }

  let view: View | null = null;
  if (phase.kind === "nda") {
    view = {
      name: phase.spec.name,
      // The document area stays empty until the assistant fills in the first detail.
      markdown: isBlankNda(ndaData, todayIsoDate()) ? null : buildNdaMarkdown(ndaData, standardTerms[MUTUAL_NDA]),
      fileName: ndaFileName(ndaData),
      steps: checklistSteps(ndaData, confirmed),
    };
  } else if (phase.kind === "document") {
    const { spec } = phase;
    view = {
      name: spec.name,
      markdown: isBlankDocument(docFields) ? null : buildDocumentMarkdown(spec, docFields, standardTerms[spec.id]),
      fileName: documentFileName(spec, docFields),
      steps: documentSteps(spec, docFields, confirmed),
    };
  }

  // Wide screens: document on the left, chat on the right taking a bit more than half the width.
  // Small screens: chat first, document below it.
  return (
    <div className="grid w-full gap-6 px-4 py-6 lg:grid-cols-[minmax(0,9fr)_minmax(0,11fr)] lg:px-8 print:block print:p-0">
      <section className="order-2 min-w-0 lg:order-1">
        <DocumentPanel
          emptyTitle={view ? `Your ${view.name} will appear here` : "Your document will appear here"}
          markdown={view?.markdown ?? null}
          fileName={view?.fileName ?? "document.md"}
          disabled={!ready}
        />
      </section>

      <aside className="order-1 print:hidden lg:sticky lg:top-6 lg:order-2 lg:h-[calc(100vh-7.5rem)] lg:self-start">
        <div className="flex h-full flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 lg:p-8">
          <div className="flex items-start justify-between gap-4">
            <h2 className="text-2xl font-semibold text-navy">Draft with AI</h2>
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
