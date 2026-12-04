import type { ReactNode } from "react";

const POINTS = [
  "11 Common Paper standard agreements, from NDAs to cloud contracts",
  "An AI assistant asks one simple question at a time",
  "Your documents are saved, so you can come back any time",
];

/** The split screen for sign in and sign up: the product on the left, the form on the right. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="grid flex-1 lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-navy p-12 text-white lg:flex">
        <p className="text-xl font-bold">
          Pre-Legal<span className="text-accent">.</span>
        </p>
        <div>
          <h2 className="max-w-md text-4xl font-semibold leading-tight tracking-tight">
            Draft legal agreements in minutes, not days.
          </h2>
          <ul className="mt-8 space-y-4">
            {POINTS.map((point) => (
              <li key={point} className="flex gap-3 text-lg text-slate-200">
                <span aria-hidden="true" className="mt-0.5 font-bold text-accent">
                  ✓
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-slate-400">
          Documents are drafts based on Common Paper templates (CC BY 4.0) and are not legal advice.
        </p>
      </section>

      <section className="flex flex-col items-center justify-center bg-white px-6 py-12">
        <p className="mb-10 text-xl font-bold text-navy lg:hidden">
          Pre-Legal<span className="text-accent">.</span>
        </p>
        {children}
      </section>
    </main>
  );
}
