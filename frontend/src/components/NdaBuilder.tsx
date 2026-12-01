"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import NdaChat from "@/components/NdaChat";
import { coerceNdaFields, greetingMessage, newMessage, toApiMessages, type UiMessage } from "@/lib/chat";
import { describeError, sendChat } from "@/lib/chatApi";
import {
  buildNdaMarkdown,
  defaultNdaFormData,
  ndaFileName,
  todayIsoDate,
  type NdaFormData,
} from "@/lib/nda";
import { useIsHydrated } from "@/lib/useIsHydrated";

/** Chat with the assistant on the left, live Mutual NDA preview on the right, with download buttons. */
export default function NdaBuilder({ standardTerms }: { standardTerms: string }) {
  const [data, setData] = useState<NdaFormData>(defaultNdaFormData);
  // Nothing is saved: refreshing the page starts a new conversation and a blank agreement.
  const [messages, setMessages] = useState<UiMessage[]>(() => [greetingMessage()]);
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

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-8 lg:grid-cols-[400px_1fr] print:block print:p-0">
      <aside className="print:hidden lg:sticky lg:top-8 lg:h-[calc(100vh-4rem)]">
        <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-1 text-lg font-semibold text-navy">Draft with AI</h2>
          <p className="mb-4 text-sm text-slate-500">
            Answer the assistant&apos;s questions. The agreement on the right fills in as you chat.
          </p>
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

      <section className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-end gap-3 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!ready}
            className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-60"
          >
            Download PDF
          </button>
          <button
            type="button"
            onClick={downloadMarkdown}
            disabled={!ready}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
          >
            Download Markdown
          </button>
        </div>
        <article className="nda-document rounded-xl border border-slate-200 bg-white px-8 py-10 shadow-sm sm:px-14 print:border-0 print:p-0 print:shadow-none">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
        </article>
        <p className="mt-3 text-center text-xs text-slate-500 print:hidden">
          “Download PDF” opens your browser’s print window. Choose “Save as PDF” as the destination.
        </p>
      </section>
    </div>
  );
}
