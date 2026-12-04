import type { ChecklistStep } from "@/lib/checklist";

/** A one-line list of what the assistant will ask about, ticked off as answers come in. */
export default function NdaChecklist({ steps }: { steps: ChecklistStep[] }) {
  const done = steps.filter((step) => step.done).length;
  return (
    <div className="mb-6">
      <p className="mb-2 text-sm font-medium text-slate-500">
        What we&apos;ll ask: <span className="text-navy">{done} of {steps.length} done</span>
      </p>
      <ol aria-label="Steps" className="flex flex-wrap gap-2">
        {steps.map((step) => (
          <li
            key={step.label}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${
              step.done ? "bg-primary/10 text-primary" : "bg-slate-100 text-slate-500"
            }`}
          >
            <span aria-hidden="true">{step.done ? "✓" : "○"}</span>
            {step.label}
            <span className="sr-only">{step.done ? " (done)" : " (to do)"}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
