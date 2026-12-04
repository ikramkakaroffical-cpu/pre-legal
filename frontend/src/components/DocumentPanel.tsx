"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type Props = {
  /** Shown while empty, e.g. "Your Pilot Agreement will appear here". */
  emptyTitle: string;
  /** The document as Markdown, or null while there is nothing to show yet. */
  markdown: string | null;
  fileName: string;
  /** Locks the buttons, e.g. while the page is still loading. */
  disabled: boolean;
};

/** The document side of the screen: an empty placeholder, or the live document with download buttons. */
export default function DocumentPanel({ emptyTitle, markdown, fileName, disabled }: Props) {
  if (markdown === null) {
    return (
      <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 p-10 text-center lg:h-[calc(100vh-7.5rem)] print:hidden">
        <h2 className="text-2xl font-semibold text-navy">{emptyTitle}</h2>
        <p className="mt-3 max-w-sm text-lg text-slate-500">Enter your information to fill the doc and get yours.</p>
      </div>
    );
  }

  function downloadMarkdown(text: string) {
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-end gap-3 print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          disabled={disabled}
          className="rounded-lg bg-secondary px-5 py-2.5 text-base font-semibold text-white shadow-sm hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
        >
          Download PDF
        </button>
        <button
          type="button"
          onClick={() => downloadMarkdown(markdown)}
          disabled={disabled}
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
  );
}
