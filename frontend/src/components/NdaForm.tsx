"use client";

import { useState } from "react";
import type { NdaFormData, Party } from "@/lib/nda";

type Props = {
  data: NdaFormData;
  /** Receives a function that derives the new form data from the latest data (like React's setState). */
  onChange: (update: (data: NdaFormData) => NdaFormData) => void;
  /** Locks every input, e.g. while the page is still loading. */
  disabled?: boolean;
};

const inputClass =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:cursor-wait";

/**
 * A labelled form field. Wraps a single input in a <label>; with `group`, wraps a set of
 * inputs (e.g. radio buttons that have their own labels) in a named group instead,
 * since labels can't be nested.
 */
function Field({
  label,
  hint,
  group = false,
  children,
}: {
  label: string;
  hint?: string;
  group?: boolean;
  children: React.ReactNode;
}) {
  const content = (
    <>
      <span className="text-sm font-medium text-slate-800">{label}</span>
      {children}
      {hint && <span className="block text-xs text-slate-500">{hint}</span>}
    </>
  );
  return group ? (
    <div role="group" aria-label={label} className="block space-y-1">
      {content}
    </div>
  ) : (
    <label className="block space-y-1">{content}</label>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 border-t border-slate-200 pt-5 first:border-t-0 first:pt-0">
      <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-indigo-700">
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

/** Radio choice between a fixed number of years and an open-ended option. */
function TermChoice({
  name,
  yearsSelected,
  years,
  yearsLabel,
  otherLabel,
  onSelect,
  onYears,
}: {
  name: string;
  yearsSelected: boolean;
  years: number;
  yearsLabel: string;
  otherLabel: string;
  onSelect: (useYears: boolean) => void;
  onYears: (years: number) => void;
}) {
  // Keep what the user is typing (it may briefly be empty); only whole numbers 1–99 are applied.
  const [text, setText] = useState(String(years));

  function handleYears(value: string) {
    setText(value);
    const n = Number(value);
    if (Number.isInteger(n) && n >= 1 && n <= 99) onYears(n);
  }

  return (
    <div className="space-y-2 text-sm text-slate-800">
      <label className="flex items-center gap-2">
        <input type="radio" name={name} checked={yearsSelected} onChange={() => onSelect(true)} />
        <input
          type="number"
          min={1}
          max={99}
          value={text}
          disabled={!yearsSelected}
          onChange={(e) => handleYears(e.target.value)}
          onBlur={() => setText(String(years))}
          aria-label={`${yearsLabel} (years)`}
          className="w-16 rounded-md border border-slate-300 px-2 py-1 disabled:bg-slate-100 disabled:text-slate-400"
        />
        <span>{yearsLabel}</span>
      </label>
      <label className="flex items-center gap-2">
        <input type="radio" name={name} checked={!yearsSelected} onChange={() => onSelect(false)} />
        <span>{otherLabel}</span>
      </label>
    </div>
  );
}

function PartyFields({
  label,
  party,
  onChange,
}: {
  label: string;
  party: Party;
  onChange: (key: keyof Party, value: string) => void;
}) {
  const set = (key: keyof Party) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    onChange(key, e.target.value);

  return (
    <Section title={label}>
      <Field label="Company">
        <input className={inputClass} value={party.company} onChange={set("company")} placeholder="Acme, Inc." />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Signer name">
          <input className={inputClass} value={party.name} onChange={set("name")} placeholder="Jane Doe" />
        </Field>
        <Field label="Title">
          <input className={inputClass} value={party.title} onChange={set("title")} placeholder="CEO" />
        </Field>
      </div>
      <Field label="Notice address" hint="An email or postal address for legal notices.">
        <textarea
          className={inputClass}
          rows={2}
          value={party.noticeAddress}
          onChange={set("noticeAddress")}
          placeholder="legal@acme.com"
        />
      </Field>
    </Section>
  );
}

export default function NdaForm({ data, onChange, disabled = false }: Props) {
  // Always build on the latest data, so two quick changes can never overwrite each other.
  const update = <K extends keyof NdaFormData>(key: K, value: NdaFormData[K]) =>
    onChange((d) => ({ ...d, [key]: value }));
  const updateParty = (party: "party1" | "party2") => (key: keyof Party, value: string) =>
    onChange((d) => ({ ...d, [party]: { ...d[party], [key]: value } }));

  return (
    <form onSubmit={(e) => e.preventDefault()}>
      {/* Disabling the outer fieldset locks every input inside it at once. */}
      <fieldset disabled={disabled} className="min-w-0 space-y-6">
        <Section title="Agreement">
          <Field label="Purpose" hint="How Confidential Information may be used.">
            <textarea
              className={inputClass}
              rows={3}
              value={data.purpose}
              onChange={(e) => update("purpose", e.target.value)}
            />
          </Field>
          <Field label="Effective date">
            <input
              type="date"
              className={inputClass}
              value={data.effectiveDate}
              onChange={(e) => update("effectiveDate", e.target.value)}
            />
          </Field>
          <Field group label="MNDA term" hint="How long this agreement lasts.">
            <TermChoice
              name="mndaTerm"
              yearsSelected={data.mndaTerm === "expires"}
              years={data.mndaTermYears}
              yearsLabel="year(s) from the Effective Date"
              otherLabel="Until terminated"
              onSelect={(useYears) => update("mndaTerm", useYears ? "expires" : "untilTerminated")}
              onYears={(n) => update("mndaTermYears", n)}
            />
          </Field>
          <Field group label="Term of confidentiality" hint="How long Confidential Information stays protected.">
            <TermChoice
              name="confidentialityTerm"
              yearsSelected={data.confidentialityTerm === "years"}
              years={data.confidentialityTermYears}
              yearsLabel="year(s) from the Effective Date"
              otherLabel="In perpetuity"
              onSelect={(useYears) => update("confidentialityTerm", useYears ? "years" : "perpetuity")}
              onYears={(n) => update("confidentialityTermYears", n)}
            />
          </Field>
        </Section>

        <Section title="Governing law">
          <Field label="State" hint="Whose laws govern the agreement.">
            <input
              className={inputClass}
              value={data.governingLaw}
              onChange={(e) => update("governingLaw", e.target.value)}
              placeholder="Delaware"
            />
          </Field>
          <Field label="Jurisdiction" hint="City or county and state of the courts.">
            <input
              className={inputClass}
              value={data.jurisdiction}
              onChange={(e) => update("jurisdiction", e.target.value)}
              placeholder="New Castle, DE"
            />
          </Field>
          <Field label="Modifications (optional)" hint="Any changes to the Standard Terms.">
            <textarea
              className={inputClass}
              rows={2}
              value={data.modifications}
              onChange={(e) => update("modifications", e.target.value)}
            />
          </Field>
        </Section>

        <PartyFields label="Party 1" party={data.party1} onChange={updateParty("party1")} />
        <PartyFields label="Party 2" party={data.party2} onChange={updateParty("party2")} />
      </fieldset>
    </form>
  );
}
