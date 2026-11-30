"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import NdaForm from "@/components/NdaForm";
import {
  buildNdaMarkdown,
  defaultNdaFormData,
  ndaFileName,
  todayIsoDate,
  type NdaFormData,
} from "@/lib/nda";

const noSubscription = () => () => {};

/** False in the prerendered HTML and while hydrating; true once React controls the page. */
function useIsHydrated(): boolean {
  return useSyncExternalStore(noSubscription, () => true, () => false);
}

/** Form on the left, live Mutual NDA preview on the right, with download buttons. */
export default function NdaBuilder({ standardTerms }: { standardTerms: string }) {
  const [data, setData] = useState<NdaFormData>(defaultNdaFormData);
  // Text typed before React takes over the page gets mixed with the defaults,
  // so the form and buttons stay locked until then (usually a split second).
  const ready = useIsHydrated();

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
      <aside className="print:hidden lg:sticky lg:top-8 lg:max-h-[calc(100vh-4rem)] lg:overflow-y-auto lg:pr-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-1 text-lg font-semibold text-slate-900">Your details</h2>
          <p className="mb-6 text-sm text-slate-500">
            Fill in the form. The agreement on the right updates as you type.
          </p>
          <NdaForm data={data} onChange={setData} disabled={!ready} />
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
