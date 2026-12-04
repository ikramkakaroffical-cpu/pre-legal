"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import NdaChat from "@/components/NdaChat";
import NdaChecklist from "@/components/NdaChecklist";
import { checklistSteps, coerceConfirmed } from "@/lib/checklist";
import { coerceNdaFields, greetingMessage, newMessage, toApiMessages, type UiMessage } from "@/lib/chat";
import { describeError, sendChat } from "@/lib/chatApi";
import {
  buildNdaMarkdown,
  defaultNdaFormData,
  isBlankNda,
  ndaFileName,
  todayIsoDate,
  type NdaFormData,
} from "@/lib/nda";
import { useIsHydrated } from "@/lib/useIsHydrated";

/** Live Mutual NDA preview (with download buttons) on the left, chat with the assistant on the right. */
export default function NdaBuilder({ standardTerms }: { standardTerms: string }) {
  const [data, setData] = useState<NdaFormData>(defaultNdaFormData);
  // Nothing is saved: refreshing the page starts a new conversation and a blank agreement.
  const [messages, setMessages] = useState<UiMessage[]>(() => [greetingMessage()]);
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

  /** Send the conversation so far, then show the reply and apply the assistant's changes. */
  async function deliver(history: UiMessage[]) {
    const request = new AbortController();
    requestRef.current = request;
    setPending(true);
    setError(null);
    try {
      const result = await sendChat(
        { messages: toApiMessages(history), fields: data, today: todayIsoDate() },
        request.signal,
      );
      setData((current) => coerceNdaFields(result.fields, current));
      setConfirmed((current) => new Set([...current, ...coerceConfirmed(result.confirmed)]));
      setMessages((current) => [...current, newMessage("assistant", result.reply)]);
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

  // Default the Effective Date to today. This runs in the browser only, after the
  // page loads, so the prerendered HTML doesn't bake in the date the site was built.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off, browser-only default
    setData((d) => (d.effectiveDate ? d : { ...d, effectiveDate: todayIsoDate() }));
  }, []);

  const markdown = useMemo(() => buildNdaMarkdown(data, standardTerms), [data, standardTerms]);

  function downloadMarkdown() {
    const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = ndaFileName(data);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  // The document area stays empty until the assistant fills in the first detail.
  const blank = isBlankNda(data, todayIsoDate());
  const steps = checklistSteps(data, confirmed);

  // Wide screens: document on the left, chat on the right taking a bit more than half the width.
  // Small screens: chat first, document below it.
  return (
    <div className="grid w-full gap-6 px-4 py-6 lg:grid-cols-[minmax(0,9fr)_minmax(0,11fr)] lg:px-8 print:block print:p-0">
      <section className="order-2 min-w-0 lg:order-1">
        {blank ? (
          <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 p-10 text-center lg:h-[calc(100vh-7.5rem)] print:hidden">
            <h2 className="text-2xl font-semibold text-navy">Your Mutual NDA will appear here</h2>
            <p className="mt-3 max-w-sm text-lg text-slate-500">
              Enter your information to fill the doc and get yours.
            </p>
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-end gap-3 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                disabled={!ready}
                className="rounded-lg bg-secondary px-5 py-2.5 text-base font-semibold text-white shadow-sm hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
              >
                Download PDF
              </button>
              <button
                type="button"
                onClick={downloadMarkdown}
                disabled={!ready}
                className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-base font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
              >
                Download Markdown
              </button>
            </div>
            <article className="nda-document rounded-2xl bg-white px-8 py-10 shadow-sm ring-1 ring-slate-200 sm:px-12 print:p-0 print:shadow-none print:ring-0">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
            </article>
            <p className="mt-3 text-center text-sm text-slate-500 print:hidden">
              “Download PDF” opens your browser’s print window. Choose “Save as PDF” as the destination.
            </p>
          </>
        )}
      </section>

      <aside className="order-1 print:hidden lg:sticky lg:top-6 lg:order-2 lg:h-[calc(100vh-7.5rem)] lg:self-start">
        <div className="flex h-full flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 lg:p-8">
          <h2 className="text-2xl font-semibold text-navy">Draft with AI</h2>
          <p className="mb-4 mt-1 text-base text-slate-500">
            Answer each question. Your NDA builds itself as you go.
          </p>
          <NdaChecklist steps={steps} />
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
